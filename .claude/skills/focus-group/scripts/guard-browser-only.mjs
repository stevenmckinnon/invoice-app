// PreToolUse hook for persona-tester: its Bash may only run scripts/pw, so a persona can't read the code.
let input = "";
for await (const chunk of process.stdin) input += chunk;

const command = JSON.parse(input).tool_input?.command ?? "";
const usesPw = /^(\S*\/)?\.claude\/skills\/focus-group\/scripts\/pw\s/.test(command.trim());
const chainsCommands = /[;&|`$<>\n]/.test(command.replace(/"[^"$`]*"|'[^']*'/g, ""));

if (!usesPw || chainsCommands) {
  console.error("Personas can only use .claude/skills/focus-group/scripts/pw, one command per call.");
  process.exit(2);
}
