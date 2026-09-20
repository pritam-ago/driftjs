export type Shell = "bash" | "zsh";

export function completionCommand(shell: string): void {
  if (shell !== "bash" && shell !== "zsh") {
    throw new Error(`unsupported shell: ${shell}`);
  }

  const script = shell === "bash" ? bashCompletion() : zshCompletion();

  process.stdout.write(script);
}

function bashCompletion(): string {
  return `
_drift_completion() {
  local cur="\${COMP_WORDS[COMP_CWORD]}"
  local prev="\${COMP_WORDS[COMP_CWORD-1]}"
  local command="\${COMP_WORDS[1]}"
  local snapshots=""
  local workspace_dir="\$PWD"

  while [[ "\$workspace_dir" != "/" ]]; do
    if [[ -d "\$workspace_dir/.drift/snapshots" ]]; then
      for snapshot in "\$workspace_dir"/.drift/snapshots/*.json; do
        [[ -e "\$snapshot" ]] || continue
        snapshot="\${snapshot##*/}"
        snapshot="\${snapshot%.json}"
        snapshots="\$snapshots \$snapshot"
      done
      break
    fi

    workspace_dir="\$(dirname "\$workspace_dir")"
  done

  case "$command" in
    init)
      COMPREPLY=( \$(compgen -W "--db" -- "\$cur") )
      ;;

    save)
      COMPREPLY=( \$(compgen -W "--db --force --json" -- "\$cur") )
      ;;

    status)
      COMPREPLY=( \$(compgen -W "--db --json --exit-code" -- "\$cur") )
      ;;

    list)
      COMPREPLY=( \$(compgen -W "--json" -- "\$cur") )
      ;;

    capture)
      COMPREPLY=( \$(compgen -W "--db --out --delta --base" -- "\$cur") )
      ;;

    diff)
      local positional_count=0
      local word

      for word in "\${COMP_WORDS[@]:2:\${COMP_CWORD}-2}"; do
        if [[ "\$word" != -* ]]; then
          ((positional_count++))
        fi
      done

      if [[ "\$cur" == -* ]]; then
        COMPREPLY=( \$(compgen -W "--json --out" -- "\$cur") )
      elif [[ \$positional_count -lt 2 ]]; then
        COMPREPLY=( \$(compgen -W "\$snapshots" -- "\$cur") )
      fi
      ;;

    restore)
      local has_db=0

      for word in "\${COMP_WORDS[@]:2:\${COMP_CWORD}-2}"; do
        if [[ "\$word" == "--db" ]]; then
          has_db=1
        fi
      done

      if [[ "\$prev" == "--db" ]]; then
        COMPREPLY=()
      elif [[ "\$cur" == -* ]]; then
        COMPREPLY=( \$(compgen -W "--db --dry-run --yes" -- "\$cur") )
      elif [[ \$has_db -eq 0 ]]; then
        COMPREPLY=( \$(compgen -W "\$snapshots" -- "\$cur") )
      fi
      ;;

    *)
      if [[ "\$cur" == -* ]]; then
        COMPREPLY=()
      else
        COMPREPLY=( \$(compgen -W "init save status list capture diff restore" -- "\$cur") )
      fi
      ;;
  esac
}

complete -F _drift_completion drift
`;
}

function zshCompletion(): string {
  return `
#compdef drift

_drift_completion() {
  local -a commands
  local -a snapshots
  local workspace_dir="\$PWD"

  commands=(
    'init:Create a drift workspace in the current directory'
    'save:Save a snapshot into the workspace'
    'status:Diff the live database against the newest saved snapshot'
    'list:List saved snapshots, newest first'
    'capture:Capture a snapshot of a Postgres database'
    'diff:Diff two snapshots at the row level'
    'restore:Restore a snapshot back into a Postgres database'
  )

  while [[ "\$workspace_dir" != "/" ]]; do
    if [[ -d "\$workspace_dir/.drift/snapshots" ]]; then
      snapshots=( "\$workspace_dir"/.drift/snapshots/*.json(N:t:r) )
      break
    fi

    workspace_dir="\${workspace_dir:h}"
  done

  _arguments -C \\
    '1:command:->command' \\
    '*:argument:->argument'

  case "\$state" in
    command)
      _describe 'command' commands
      ;;

    argument)
      case "\${words[2]}" in
        init)
          _arguments '--db[Postgres connection string]:connection string:'
          ;;

        save)
          _arguments \\
            '--db[Postgres connection string]:connection string:' \\
            '--force[Replace an existing snapshot]' \\
            '--json[Print machine-readable JSON]'
          ;;

        status)
          _arguments \\
            '--db[Postgres connection string]:connection string:' \\
            '--json[Print machine-readable JSON]' \\
            '--exit-code[Exit 1 when there is drift]'
          ;;

        list)
          _arguments '--json[Print machine-readable JSON]'
          ;;

        capture)
          _arguments \\
            '--db[Postgres connection string]:connection string:' \\
            '--out[Output file]:file:_files' \\
            '--delta[Diff against --base]' \\
            '--base[Base snapshot]:file:_files'
          ;;

        diff)
          _arguments \\
            '--json[Print machine-readable JSON]' \\
            '--out[Output file]:file:_files' \\
            '1:base snapshot:($snapshots)' \\
            '2:current snapshot:($snapshots)'
          ;;

        restore)
          _arguments \\
            '--db[Postgres connection string]:connection string:' \\
            '--dry-run[Print SQL without executing]' \\
            '--yes[Skip confirmation]' \\
            '1:snapshot:($snapshots)'
          ;;
      esac
      ;;
  esac
}

_drift_completion "\$@"
`;
}
