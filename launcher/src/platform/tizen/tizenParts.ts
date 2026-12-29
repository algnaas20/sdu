import type { PartId } from "../../shared/lighten/parts";

interface Names {
  /** Service apps of Samsung's app manager. */
  readonly apps: readonly string[];
  /** Units that start outside of it. */
  readonly units?: readonly string[];
}

const both = (...names: readonly string[]) =>
  names.reduce<string[]>((all, name) => [...all, name + ".service", name + ".path"], []);

/**
 * By part. Most were turned off on the maintainer's S90C one group after the other (SAMSUNG-TUNING.md, C); Gaming Hub, the work
 * computer, the survey and the log sender came with 2.1.0. What a TV does not have is left out; the protected list of B1 is
 * never here (tizenParts.test.ts).
 */
export const TIZEN_PARTS: Readonly<Partial<Record<PartId, Names>>> = {
  ads: {
    apps: [
      "com.samsung.tv.adagent-service",
      "com.samsung.tv.preview-updater",
      "org.tizen.rm-survey",
    ],
    units: [
      "adagent-service.service",
      "pisa-service.service",
      "pisa-service.path",
      "pisa-service.socket",
      "contents-recognition-service.service",
      "org.tizen.tv.sp-kpi.service",
      "issue_report_agent.service",
      "emergency-log-transmitter.service",
      "devicetracker.service",
      "abnormal_user_behavior.service",
      "org.tizen.tv.tagpro-service-tv.service",
    ],
  },
  voice: {
    apps: [
      "org.tizen.voice-onboarding",
      "org.tizen.multi-assistant-service",
      "com.samsung.tv.voice-instant-app",
      "com.samsung.tv.voiceassistant-music",
      "com.samsung.tv.bixby-context-client",
      "com.samsung.tv.bixby-prov",
      "com.samsung.tv.bixbycapsuleviewer",
      "com.samsung.tv.mybixby",
      "com.samsung.tv.wakeup-engine-bixby",
      "com.samsung.tv.farfieldvoice",
      "com.samsung.tv.ondevice-voice",
      "org.tizen.voice-app",
      "org.tizen.voice-app-service",
      "org.tizen.voice-client",
      "com.samsung.tv.utterance-recommender-core",
      "com.samsung.tv.utterance-recommender-app",
      "com.samsung.tv.cnvoice",
      "com.samsung.tv.cnvoice-assistant",
      "com.samsung.tv.searchall",
      "com.samsung.tv.fuzzy-search-engine",
    ],
    units: [
      "org.tizen.multi-assistant-service.service",
      ...both(
        "com.samsung.tv.bixby-prov",
        "com.samsung.tv.farfieldvoice",
        "com.samsung.tv.ondevice-voice",
        "org.tizen.voice-app",
        "org.tizen.voice-client",
      ),
      "com.samsung.tv.voiceassistant-music.service",
    ],
  },
  phone: {
    apps: ["org.tizen.ScreenMirroring-app-tv", "dmr_service_app", "p2p-asm", "p2p-asm-UI"],
    units: [
      "mirroring-recognition-manager.service",
      "scmirroring.server.service",
      "screen_sharing.service",
      "vd_dmr.service",
      "p2p-asm.service",
    ],
  },
  iphone: {
    apps: ["com.samsung.tv.airplay-app-2", "com.samsung.tv.airplay-app-2-dummy", "com.samsung.tv.airplay-service-2"],
    units: both("com.samsung.tv.airplay-service-2"),
  },
  channels: {
    apps: [
      "org.tizen.channel-list",
      "org.tizen.channel-search",
      "com.samsung.tv.channel-list",
      "com.samsung.tv.autosetup-channel-list",
      "com.samsung.tv.broadcastingmenu",
    ],
  },
  things: {
    apps: [
      "com.samsung.tizen.smartthings-client",
      "com.samsung.tizen.smartthings-thing",
      "com.samsung.tv.smartthingsfind-daemon",
      "com.samsung.tv.iot-hub-control",
      "com.samsung.tizen.mcf-agent",
      "com.samsung.tv.MultiControl-Service",
      "com.samsung.tv.buds-scanner",
      "com.samsung.tizen.samsung-cloud",
      "com.samsung.tv.tvsensor-iot-service",
      "com.samsung.tv.health-mde-service",
      "com.samsung.tv.tap-service-agent",
      "com.samsung.tv.content-tiles-provider",
      "com.samsung.tv.waapp-contents-provider",
    ],
  },
  tvplus: {
    apps: [
      "com.samsung.tv.slive-daemon",
      "com.samsung.tv.contentservicemanager",
      "com.samsung.tv.vd-sc-client-service",
      "com.samsung.tv.aoc-enabler",
    ],
    units: ["bms.service", "bms.path", "slive-provider-daemon.path", "slive-provider-daemon.service"],
  },
  games: { apps: ["com.samsung.tv.ghdaemon", "com.samsung.tv.gaminghub"], units: both("com.samsung.tv.ghdaemon") },
  computer: {
    apps: [
      "org.tizen.remotepc",
      "com.samsung.tv.coba.remoteworkspace",
      "com.samsung.tv.workspace-plugin",
      "WSRedi0001.WorkspaceRedi",
    ],
    units: ["org.tizen.remotepc.service", "wireless-cam-service.service"],
  },
};
