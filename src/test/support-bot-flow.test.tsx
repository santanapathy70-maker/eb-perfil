import { describe, expect, it, vi, beforeEach } from "vitest";
import { QueryClient, QueryClientProvider, queryOptions } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import type { SupportTicket } from "@/lib/app-types";
import {
  DEFAULT_CACHE_TTL_MS,
  fetchWithCacheAndTimeout,
  ttlCacheInvalidate,
  ttlCacheSet,
} from "@/lib/performance";

const mockAskBot = vi.fn();
const mockRpcCall = vi.fn();
let mockBackendTickets: SupportTicket[] = [];

const MOCK_ME = {
  id: "user-1",
  email: "roblox-123@ebperfil.local",
  isAdmin: false,
  isInstructor: false,
  isCreator: false,
  isOwner: false,
  isStaffAdmin: false,
  vipActive: false,
  activeSlot: 1,
  maxSlots: 1,
  slots: [],
  activeBadges: [],
  ownedItems: [],
  missions: [],
  profile: {
    id: "user-1",
    roblox_id: 123,
    nick: "Soldado_Teste",
    display_name: "Soldado_Teste",
    war_name: "Soldado Teste",
    rank: "Soldado",
    division: null,
    group_role: "Soldado",
    coins: 500,
    spins: 0,
    vip_until: null,
    bio: null,
    discord_username: null,
    discord_code: null,
    discord_verified: false,
    equipped_banner: null,
    equipped_frame: null,
    equipped_tag: null,
    equipped_nick_effect: null,
    custom_nick_palette: null,
    cdp_started_at: new Date().toISOString(),
    last_daily_claim_at: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
};

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    inputValidator: () => ({
      handler: () => vi.fn(),
    }),
  }),
  useServerFn: () => mockAskBot,
}));

vi.mock("@/lib/ai.functions", () => ({
  askSupportBotReply: vi.fn(),
}));

vi.mock("@/lib/queries", () => ({
  meQuery: queryOptions({
    queryKey: ["me"],
    queryFn: async () => MOCK_ME,
  }),
  supportTicketsQuery: queryOptions({
    queryKey: ["support-tickets"],
    queryFn: async () =>
      fetchWithCacheAndTimeout("support-tickets", async () => structuredClone(mockBackendTickets), {
        ttlMs: DEFAULT_CACHE_TTL_MS,
        timeoutMs: 3_000,
        label: "Suporte",
        fallback: [],
      }),
  }),
  rpcCall: (...args: unknown[]) => mockRpcCall(...args),
}));

vi.mock("@/lib/eb-autonomous-engine", () => ({
  getTicketMemory: () => null,
  pickActiveSectorMembers: () => [{ id: "team_tickets_lucas_andrade_eb", nick: "Lucas_AndradeEB" }],
  useAutonomousSnapshot: () => ({ onlineTicketsStaff: 3 }),
}));

vi.mock("@/components/error-boundary", () => ({
  ErrorBoundary: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

import { Route } from "@/routes/_authenticated/suporte";

function makeBaseTicket(overrides?: Partial<SupportTicket>): SupportTicket {
  const now = new Date().toISOString();
  return {
    id: "tk-1",
    userId: "user-1",
    userNick: "Soldado_Teste",
    category: "Dúvidas",
    subject: "Como zerar CDP",
    message: "Como faço para zerar meu CDP usando código?",
    proofUrl: null,
    status: "aberto",
    replies: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function renderSuporte(initialTickets: SupportTicket[]) {
  mockBackendTickets = structuredClone(initialTickets);
  ttlCacheSet("support-tickets", structuredClone(initialTickets), DEFAULT_CACHE_TTL_MS);

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  queryClient.setQueryData(["me"], MOCK_ME);
  queryClient.setQueryData(["support-tickets"], structuredClone(initialTickets));

  const Component = Route.options.component!;
  render(
    <QueryClientProvider client={queryClient}>
      <Component />
    </QueryClientProvider>,
  );

  return { queryClient };
}

describe("Fluxo completo do bot de suporte (Lucas_AndradeEB)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ttlCacheInvalidate();
    mockRpcCall.mockImplementation(async (fn: string, args: Record<string, unknown>) => {
      if (fn === "reply_support_ticket") {
        const ticketId = String(args["_ticket_id"] ?? "");
        const msg = String(args["_message"] ?? "");
        const teamId =
          typeof args["_team_attendant_id"] === "string" ? args["_team_attendant_id"] : null;
        const teamNick =
          typeof args["_team_attendant_nick"] === "string" ? args["_team_attendant_nick"] : null;
        const target = mockBackendTickets.find((t) => t.id === ticketId);
        if (target) {
          target.replies.push({
            id: `srv-${target.replies.length + 1}`,
            authorId: teamId ?? "user-1",
            authorNick: teamNick ?? "Soldado_Teste",
            isStaff: Boolean(teamId),
            message: msg,
            createdAt: new Date().toISOString(),
          });
          if (teamId && target.status === "aberto") target.status = "em_atendimento";
        }
        return true;
      }
      return "tk-new";
    });
  });

  it("exibe 'está digitando...', salva e renderiza imediatamente a resposta do bot sem sumir pelo cache antigo", async () => {
    let resolveBot!: (val: { reply: string; attendantId: string; attendantNick: string }) => void;
    mockAskBot.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveBot = resolve;
        }),
    );

    renderSuporte([makeBaseTicket()]);

    const input = screen.getByPlaceholderText("Escrever resposta neste chamado...");
    fireEvent.change(input, { target: { value: "Onde coloco o código de CDP?" } });
    fireEvent.click(screen.getByRole("button", { name: /Responder/i }));

    await waitFor(() => {
      expect(screen.getByText("Onde coloco o código de CDP?")).toBeInTheDocument();
      expect(screen.getByText("Lucas_AndradeEB está digitando...")).toBeInTheDocument();
    });

    resolveBot({
      reply: "Você pode resgatar códigos ativos direto no seu slot para zerar o CDP.",
      attendantId: "team_tickets_lucas_andrade_eb",
      attendantNick: "Lucas_AndradeEB",
    });

    await waitFor(() => {
      expect(
        screen.getByText("Você pode resgatar códigos ativos direto no seu slot para zerar o CDP."),
      ).toBeInTheDocument();
      expect(screen.queryByText("Lucas_AndradeEB está digitando...")).not.toBeInTheDocument();
    });
  });

  it("remove o indicador de digitação no finally e exibe erro visível com botão Tentar novamente quando a API falha", async () => {
    mockAskBot.mockRejectedValueOnce(new Error("GEMINI_API_KEY não configurada no servidor."));

    renderSuporte([makeBaseTicket()]);

    const input = screen.getByPlaceholderText("Escrever resposta neste chamado...");
    fireEvent.change(input, { target: { value: "Teste de erro" } });
    fireEvent.click(screen.getByRole("button", { name: /Responder/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
      expect(screen.getByText("GEMINI_API_KEY não configurada no servidor.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Tentar novamente/i })).toBeInTheDocument();
      expect(screen.queryByText("Lucas_AndradeEB está digitando...")).not.toBeInTheDocument();
    });

    mockAskBot.mockResolvedValueOnce({
      reply: "Resposta recuperada após nova tentativa.",
      attendantId: "team_tickets_lucas_andrade_eb",
      attendantNick: "Lucas_AndradeEB",
    });

    fireEvent.click(screen.getByRole("button", { name: /Tentar novamente/i }));

    await waitFor(() => {
      expect(screen.getByText("Resposta recuperada após nova tentativa.")).toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
  });

  it("trata resposta vazia da IA como erro visível em vez de desaparecer silenciosamente", async () => {
    mockAskBot.mockResolvedValueOnce({
      reply: "   ",
      attendantId: "team_tickets_lucas_andrade_eb",
      attendantNick: "Lucas_AndradeEB",
    });

    renderSuporte([makeBaseTicket()]);

    const input = screen.getByPlaceholderText("Escrever resposta neste chamado...");
    fireEvent.change(input, { target: { value: "Pergunta qualquer" } });
    fireEvent.click(screen.getByRole("button", { name: /Responder/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
      expect(
        screen.getByText("A API do Gemini retornou uma resposta vazia para o suporte."),
      ).toBeInTheDocument();
      expect(screen.queryByText("Lucas_AndradeEB está digitando...")).not.toBeInTheDocument();
    });
  });
});
