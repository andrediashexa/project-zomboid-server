# Project Zomboid Server — Brand Kit
**Versão 1.0 | Identidade visual independente**

Este kit reúne a marca para um projeto de servidor dedicado Project Zomboid com implantação em Docker.

![Prancha da identidade visual](brand/pzs-brand-board.png)

## Arquivos e recomendações

| Uso | Arquivo |
|---|---|
| Logo principal, alta resolução e fundo transparente | `logos/pzs-logo-original.png` |
| Interface web, documentação | `logos/pzs-logo-512.png` ou `logos/pzs-logo-1024.webp` |
| Avatar do GitHub, Discord ou Docker Hub | `icons/pzs-avatar-dark-512.png` |
| Ícone do painel | `icons/pzs-icon-128.png` |
| Favicon | `icons/favicon.ico` |
| Apple Touch Icon | `icons/pzs-icon-180.png` |
| Ícone PWA | `icons/pzs-icon-192.png` ou `icons/pzs-icon-512.png` |
| README do GitHub/GitLab | `banners/pzs-readme-1600x500.png` |
| GitHub Social Preview e Open Graph | `banners/pzs-social-1280x640.png` |
| Guia de identidade | `brand/guia-da-marca.md` |
| Paleta e design tokens | `brand/colors.css` e `brand/colors.json` |
| Snippets para integração | `integracao/` |

## Instalação no projeto

Copie os diretórios `logos`, `icons` e `banners` para `assets/branding/` no repositório. Os caminhos nos snippets seguem essa estrutura.

Use a imagem de Social Preview como arte das configurações do repositório; o banner README pode ser incorporado diretamente no Markdown.

As imagens da marca são originais em formato raster. PNG e WebP preservam transparência nas versões que não incluem um fundo. Não há master vetorial SVG.

**Nota:** identidade para um projeto independente de servidor. Não representa uma marca oficial do jogo nem de provedores de containers.
