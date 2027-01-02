const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { withDangerousMod } = require('expo/config-plugins');

const ROOM_PROGUARD_RULE =
  '-keep class * extends androidx.room.RoomDatabase { <init>(); }';

module.exports = function withRoomDatabaseProguardRules(config) {
  return withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const proguardPath = join(
        modConfig.modRequest.platformProjectRoot,
        'app',
        'proguard-rules.pro',
      );
      const current = readFileSync(proguardPath, 'utf8');
      if (!current.includes(ROOM_PROGUARD_RULE)) {
        const separator = current.endsWith('\n') ? '\n' : '\n\n';
        writeFileSync(
          proguardPath,
          `${current}${separator}# Keep RoomDatabase implementations instantiated via reflection (e.g. WorkManager)\n${ROOM_PROGUARD_RULE}\n`,
        );
      }
      return modConfig;
    },
  ]);
};
