#!/usr/bin/env bash
# One-time: give the VPS a 4 GB swap file (it had none). With the database on
# the same box, a deploy build spiking memory must slow down, not get a
# process OOM-killed. Safe to run again: it does nothing if swap already exists.
#   sudo bash scripts/setup-swap.sh
set -euo pipefail

SIZE="${SWAP_SIZE:-4G}"
if swapon --show --noheadings | grep -q .; then
  echo "==> Swap already active:"; swapon --show; exit 0
fi
[ -e /swapfile ] && { echo "!! /swapfile exists but is not active - check it by hand" >&2; exit 1; }

fallocate -l "$SIZE" /swapfile
chmod 600 /swapfile
mkswap /swapfile >/dev/null
swapon /swapfile
grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
# Use swap only under real memory pressure.
echo 'vm.swappiness=10' > /etc/sysctl.d/99-envision-swap.conf
sysctl -q -p /etc/sysctl.d/99-envision-swap.conf
echo "==> Swap on:"; swapon --show
