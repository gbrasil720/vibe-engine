Binários (PNG, OGG, mapas) não estão neste exemplo conceitual; só os `.meta.json`.

Cada asset tem um `.meta.json` ao lado com um **ID lógico** (`sprites/player`). O código referencia o ID, nunca o caminho do arquivo, então mover ou renomear o PNG não quebra nada. `vibe dev` gera o `.meta.json` padrão quando você solta um arquivo novo em `assets/`.

Esperado num projeto real:

```text
assets/
├── sprites/player.png + .meta.json   # spritesheet 16x24
├── sprites/coin.png + .meta.json
├── sprites/slime.png + .meta.json
├── tilemaps/level-1.json + .meta.json  # Tiled/LDtk exportado
└── audio/coin.ogg, jump.ogg, hurt.ogg + .meta.json
```
