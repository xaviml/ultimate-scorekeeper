#!/usr/bin/env bash
# Prepares the production server for the pull request previews. It runs by hand,
# with the root key (SSH_KEY), the first time and after a change in server/.
# docs/hosting.md has the steps around it. What exists is kept.
#
# It adds files and a user and restarts nothing: the previews' addresses only
# start to work with the next caddy.sh.
source "$(dirname "$0")/../lib.sh"

# The previews' own key, the one GitHub gets.
: "${PREVIEW_SSH_KEY:?is not set}"
ip=$(server_ip)

if [[ ! -f $PREVIEW_SSH_KEY ]]; then
  (umask 077 && mkdir -p "$(dirname "$PREVIEW_SSH_KEY")")
  ssh-keygen -q -t ed25519 -N '' -C "$SERVER_NAME-previews" -f "$PREVIEW_SSH_KEY"
  echo "SSH key created in $PREVIEW_SSH_KEY"
fi

tar -C "$(dirname "$0")/server" -c . | on_server "$ip" '
  set -e
  mkdir -p /opt/previews
  tar -C /opt/previews --no-same-owner -x
  chmod 700 /opt/previews
  install -m 755 /opt/previews/scorekeeper-preview /usr/local/sbin/
  rm /opt/previews/scorekeeper-preview
  id previews >/dev/null 2>&1 || useradd --system --create-home --shell /bin/sh --password "*" previews
  echo "previews ALL=(root) NOPASSWD: /usr/local/sbin/scorekeeper-preview" >/etc/sudoers.d/.previews
  chmod 440 /etc/sudoers.d/.previews
  visudo -cqf /etc/sudoers.d/.previews
  mv /etc/sudoers.d/.previews /etc/sudoers.d/previews
'

# The key cannot open a shell: whatever it asks for ends up as the arguments of
# that one command.
{
  # shellcheck disable=SC2016 # the variable is the server's
  printf 'restrict,command="sudo -n /usr/local/sbin/scorekeeper-preview $SSH_ORIGINAL_COMMAND" '
  ssh-keygen -y -f "$PREVIEW_SSH_KEY"
} | on_server "$ip" '
  set -e
  mkdir -p ~previews/.ssh
  cat >~previews/.ssh/authorized_keys
  chmod 755 ~previews/.ssh
  chmod 644 ~previews/.ssh/authorized_keys
'

# The server's identity, for GitHub to check.
cp "$SSH_KEY.known_hosts" "$PREVIEW_SSH_KEY.known_hosts"
SSH_KEY=$PREVIEW_SSH_KEY SSH_USER=previews SSH_HOST_KEY_CHECKING=yes on_server "$ip" list >/dev/null
echo 'The server is ready for the previews'

# One user and password for everybody who tries the previews.
if on_server "$ip" 'test -e /opt/caddy/previews.env'; then
  echo 'The previews keep their password: it is in /opt/caddy/previews.env'
else
  password=$(openssl rand -hex 16)
  printf 'PREVIEWS=on\n# base64 of user:password\nPREVIEWS_AUTH=%s\n' "$(printf 'preview:%s' "$password" | base64 -w0)" |
    on_server "$ip" 'umask 077 && mkdir -p /opt/caddy && cat >/opt/caddy/previews.env'
  echo "To open a preview: user preview, password $password"
fi
echo 'Now run deploy/caddy.sh, which turns their addresses on'
