# Publishing a release

Install and authenticate the GitHub CLI (`gh auth login`) with permission to publish releases. Check out `main`, commit the latest entry in `data/version-history.js`, and push it to `origin`. The working tree must be clean.

Run:

```sh
node .github/scripts/release.js v2026.11.22
```

Alternatively, run the **Publish release** workspace task and enter the tag when prompted.

Use the desired tag instead of the example. The command checks the app version and remote `main`, creates the remote tag and immediately publishes the release at that commit. It uses the latest version-history entry's changes as release notes and appends a changelog link from the latest published release. A published release triggers the existing macOS and Windows build workflows, which attach the desktop packages and checksums when they succeed.

Point releases can use a fourth version component, such as `2026.11.22.1`, in version history and the release tag. The native desktop version remains the first three components for Tauri compatibility.

If publication fails, inspect the tag and release on GitHub before retrying; the command refuses to overwrite an existing tag. Monitor both build workflows and confirm their assets appear on the release.
