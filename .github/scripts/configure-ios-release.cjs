const { writeFileSync } = require('node:fs');
const { IOSConfig } = require('expo/config-plugins');

const [teamId, profileId, bundleId] = process.argv.slice(2);
const xcode = IOSConfig.XcodeUtils;
const project = xcode.getPbxproj(process.cwd());
const { target } = xcode.getApplicationNativeTarget({
  project,
  projectName: 'app',
});
const [, release] = xcode.getBuildConfigurationForListIdAndName(project, {
  configurationListId: target.buildConfigurationList,
  buildConfiguration: 'Release',
});

Object.assign(release.buildSettings, {
  CODE_SIGN_STYLE: 'Manual',
  CODE_SIGN_IDENTITY: '"Apple Distribution"',
  DEVELOPMENT_TEAM: teamId,
  PROVISIONING_PROFILE_SPECIFIER: profileId,
});
writeFileSync(project.filepath, project.writeSync());

process.stdout.write(
  JSON.stringify({
    method: 'app-store-connect',
    destination: 'upload',
    manageAppVersionAndBuildNumber: false,
    teamID: teamId,
    signingStyle: 'manual',
    signingCertificate: 'Apple Distribution',
    provisioningProfiles: { [bundleId]: profileId },
  }),
);
