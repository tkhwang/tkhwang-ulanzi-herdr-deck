# shellcheck shell=bash
# Message prefixes shared by install.sh and uninstall.sh (sourced, not run):
#   [*] information   [+] success   [-] failure or something to fix (stderr)
# Colored only when the stream is a terminal and NO_COLOR is unset.
if [[ -t 1 && -z "${NO_COLOR:-}" ]]; then
  MSG_INFO=$'\033[34m' MSG_OK=$'\033[32m' MSG_OFF=$'\033[0m'
else
  MSG_INFO="" MSG_OK="" MSG_OFF=""
fi
if [[ -t 2 && -z "${NO_COLOR:-}" ]]; then
  MSG_BAD=$'\033[31m' MSG_BAD_OFF=$'\033[0m'
else
  MSG_BAD="" MSG_BAD_OFF=""
fi

info() { printf '%s[*]%s %s\n' "$MSG_INFO" "$MSG_OFF" "$*"; }
ok() { printf '%s[+]%s %s\n' "$MSG_OK" "$MSG_OFF" "$*"; }
bad() { printf '%s[-]%s %s\n' "$MSG_BAD" "$MSG_BAD_OFF" "$*" >&2; }
