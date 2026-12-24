# Notices

## AeroTizen

SDU is a modified version of AeroTizen, tag `launcher-v3.6.0` (commit `13e5c4b`),
https://github.com/helalaou/AeroTizen. Copyright (c) 2026 Hamza El Alaoui. MIT licence.
The first commit of this repository is the unmodified upstream tree.

## Fonts

- Noto Kufi Arabic (`launcher/src/home/components/SaduDashboard/kufi.woff2`):
  Copyright 2022 The Noto Project Authors. SIL Open Font License 1.1, see `kufi.OFL.txt` beside it.
- IBM Plex Sans Arabic (`launcher/src/home/components/SaduDashboard/plex.woff2`):
  Copyright 2017 IBM Corp. with Reserved Font Name "Plex". SIL Open Font License 1.1,
  see `plex.OFL.txt` beside it.
- `android/app/src/main/assets/idle/kufi.ttf` and `plex.ttf` are the same two files, only unpacked from WOFF2 to TTF by
  `tools/woff2-to-ttf.mjs` (Android's own text drawing reads no WOFF2). The same licences apply.

## Wallpaper

The pictures in `launcher/assets/turaif/` are original renders made for SDU,
released under the same MIT licence.

## App logos

The images in `launcher/assets/dock/` are the logos of the apps they stand for (Netflix,
YouTube, Emby, Samsung Gaming Hub, Samsung e-Manual, the Samsung browser, Thmanyah, Vetro,
0Player and an alternative YouTube client). Each logo belongs to the owner of that app and is not
covered by this repository's MIT licence. SDU uses a logo only on the Home tile of the same app,
to make that tile look better (`launcher/src/home/saduApps.ts` maps each Tizen app id to its
logo). If you own one of these logos and want it removed, open an issue.

## Data services

The Home cards read public data at run time: weather from Open-Meteo (https://open-meteo.com)
and football fixtures from ESPN's public endpoints. Their terms apply to that data; none of it
is stored in this repository.

## Trademarks

SDU is not affiliated with Samsung. Samsung, Tizen and the app names that appear in the code
(as Tizen app ids) belong to their owners.
