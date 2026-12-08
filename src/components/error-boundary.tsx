import React, { Component, type ReactNode, type ErrorInfo } from "react";
import { reportHealError, executeDeepSelfHealing } from "@/lib/self-healing";
import { Button } from "@/components/ui/button";
import { ShieldAlert, RefreshCw, Home } from "lucide-react";

interface Props {
  children: ReactNode;
  moduleName?: string;
}

interface State {
  hasError: boolean;
  error?: Error;
  repairing: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    repairing: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, repairing: false };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    const mod = this.props.moduleName || "Módulo Geral";
    console.error(`[EB Perfil Self-Healing] Catch error in ${mod}:`, error, errorInfo);
    reportHealError(mod, error, errorInfo.componentStack || "Render Crash");
  }

  private handleAutoRepair = async () => {
    this.setState({ repairing: true });
    try {
      await executeDeepSelfHealing();
      setTimeout(() => {
        this.setState({ hasError: false, error: undefined, repairing: false });
        window.location.reload();
      }, 800);
    } catch {
      this.setState({ repairing: false });
      window.location.reload();
    }
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto grid min-h-[50vh] w-full max-w-lg place-items-center px-4 py-12">
          <div className="w-full rounded-2xl border border-destructive/50 bg-card p-8 text-center shadow-2xl space-y-4">
            <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-destructive/20 text-destructive animate-bounce">
              <ShieldAlert className="size-8" />
            </div>
            <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-destructive">
              Mecânico Ativado: Erro Interceptado
            </h2>
            <p className="text-xs text-muted-foreground leading-relaxed">
              O motor de auto-reparo interceptou uma falha neste componente antes que afetasse o
              resto do sistema.
            </p>
            {this.state.error && (
              <div className="rounded-xl border border-border bg-background/60 p-3 text-left font-mono text-[0.7rem] text-destructive overflow-x-auto">
                {this.state.error.message}
              </div>
            )}
            <div className="flex flex-col gap-2 pt-2">
              <Button
                className="btn-glow font-bold w-full"
                onClick={this.handleAutoRepair}
                disabled={this.state.repairing}
              >
                <RefreshCw
                  className={`size-4 mr-2 ${this.state.repairing ? "animate-spin" : ""}`}
                />
                {this.state.repairing ? "Reparando Sistema..." : "Consertar Este Erro Agora"}
              </Button>
              <Button
                variant="outline"
                className="font-bold w-full"
                onClick={() => (window.location.href = "/painel")}
              >
                <Home className="size-4 mr-2" /> Retornar ao Painel
              </Button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
