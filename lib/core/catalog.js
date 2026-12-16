/**
 * The first six plugins worth installing. Versions are pinned to the release
 * line this build was tested against; the install command is the exact one the
 * plugin's own README shows.
 */
export const FIRST_PLUGINS = [
  {
    name: 'dsh-doctor',
    version: '^0.1.0',
    why: 'Read-only scan for duplicate tool names, engine mismatches and missing bundle patches. The first thing to run when a plugin "does nothing".',
  },
  {
    name: '@liuhange/dsh-clean',
    version: '^0.1.0',
    why: 'Shows what the DSH home is really using on disk, and reclaims it with a recycle bin you can restore from.',
  },
  {
    name: 'dsh-explain',
    version: '^0.1.0',
    why: 'Turns a pasted error into the cause and the one command that fixes it, offline.',
  },
  {
    name: '@liuhange/dsh-permit',
    version: '^0.1.0',
    why: 'Shows what a plugin can read, write, exec and call before you install it.',
  },
  {
    name: 'dsh-source-check',
    version: '^0.1.0',
    why: 'Opens every link in an answer and grades it, so a confident paragraph with a dead citation does not ship.',
  },
  {
    name: 'dsh-run-story',
    version: '^0.1.0',
    why: 'Exports one session as a single offline HTML page with keys and absolute paths removed — for tutorials and bug reports.',
  },
]

export function installCommand(name, profile = 'web') {
  return `dsh plugin --profile ${profile} add ${name}`
}
