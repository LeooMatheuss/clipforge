# Instalação no Ubuntu

## Pré-requisitos

```bash
sudo apt update
sudo apt install -y ffmpeg git
```

Verifique:

```bash
ffmpeg -version   # >= 4.x recomendado
ffprobe -version
```

## Node.js 20+

Se ainda não tiver Node 20:

```bash
# opção 1: tarball oficial
mkdir -p ~/.local/node
curl -fsSL https://nodejs.org/dist/v20.19.0/node-v20.19.0-linux-x64.tar.xz | tar -xJ -C ~/.local/node --strip-components=1
echo 'export PATH="$HOME/.local/node/bin:$PATH"' >> ~/.bashrc
source ~/.bashrc

# opção 2: NodeSource
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
```

## Rodando a partir do código-fonte

```bash
git clone <repo> clipforge
cd clipforge
npm install
npm run dev        # desenvolvimento com hot reload
```

## Gerando o pacote instalável

```bash
npm run build
npm run package    # gera AppImage e .deb em dist/
```

Instale o `.deb`:

```bash
sudo dpkg -i dist/clipforge_*.deb
# ou rode o AppImage diretamente:
chmod +x dist/ClipForge-*.AppImage && ./dist/ClipForge-*.AppImage
```

## Variáveis de ambiente úteis

| Variável | Uso |
|---|---|
| `CLIPFORGE_FFMPEG` | Caminho alternativo do binário ffmpeg |
| `CLIPFORGE_FFPROBE` | Caminho alternativo do binário ffprobe |

Sem essas variáveis, o app procura `ffmpeg`/`ffprobe` no `PATH` e em caminhos comuns (`/usr/bin`, `/usr/local/bin`, `/snap/bin`).

## Solução de problemas

- **App não abre / tela preta**: rode `npm run typecheck` e veja `~/.config/clipforge/logs` (se existir) ou inicie pelo terminal com `npm run dev` para ver erros.
- **"ffmpeg não encontrado"**: instale com `sudo apt install ffmpeg` ou defina `CLIPFORGE_FFMPEG`.
- **Vídeo sem suporte no player**: o ClipForge gera automaticamente uma prévia transcodificada em cache (H.264) — o arquivo original não é tocado.
