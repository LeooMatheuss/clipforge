# tests/e2e

Testes E2E dirigindo a interface do Electron.

Procedimento verificado manualmente:
importar → abrir no editor → seek na timeline → marcar I/O → criar clipes →
exportar (auto e preciso) → fila processa → arquivos válidos no disco →
fechar e reabrir (persistência).

Automação futura: Playwright contra `npx electron-vite preview`.
