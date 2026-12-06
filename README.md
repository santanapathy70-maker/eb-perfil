# Emperor Rank Compass

Crie um aplicativo web (mobile-first) chamado EB Perfil para o grupo militar do Roblox EB Emperor (ID 739314350). Use fundo escuro em verde-oliva profundo (#0F1A12), cartões em verde-musgo (#18291D) com bordas discretas e botões em amarelo-âmbar (#F59E0B).

Crie uma barra de navegação inferior fixa com 4 abas: Painel, Operações, Patentes e Perfil.

1. Painel: Mostre o cartão de identificação do militar (nick e patente atual), uma barra de progresso de tempo para a próxima promoção (CDP), um carrossel horizontal com os próximos treinos e botão "Confirmar Presença", e um acordeão recolhível com o "Código de Conduta" e "Como Usar".

2. Operações: Lista de treinos agendados onde instrutores podem criar novos horários e soldados podem confirmar presença.

3. Patentes: Formulário para instrutores registrarem promoções colocando o nick do jogador, a nova patente, o motivo e anexando a foto de prova (print do treino). Todas as promoções devem ficar salvas em uma lista de "Registro de Ações" visível para todos.

4. Perfil: Mostra a ficha completa do militar, histórico de promoções recebidas e dados do usuário.

Configure o sistema para permitir login de usuários e configure o PWA (manifest.json) com o nome EB Perfil para que o site possa ser instalado na tela inicial do celular como aplicativo.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://emperor-rank-compass.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/151e2b5e-7da4-4a8a-8ff9-c419ff9ebbee).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
