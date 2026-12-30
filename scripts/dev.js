// Run the local Expo CLI with the development app's Android ID and URL scheme.
process.env.PACE_DEV = "1";
process.argv.splice(2, 0, "start", "--dev-client", "--lan", "--scheme", "pacedev");
require("expo/bin/cli");
