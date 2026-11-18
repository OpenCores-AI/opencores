# NAT lab (not run)

`run.sh` builds two home networks behind real NAT and a bootstrap/relay server
with Linux network namespaces and iptables, then starts two hive daemons and
makes one ask the other. It exists because real NATs cannot be simulated on the
machine this code was written on (macOS, no namespaces, Docker not running).

**It has never been executed.** Only `bash -n` was run on it. Expect to fix
small things the first time. Read it before running it as root.

```
sudo ./run.sh cone        # plain MASQUERADE: hole punching has a chance
sudo ./run.sh symmetric   # MASQUERADE --random-fully: expect the relay path
sudo ./run.sh clean
```

What it would tell us that the localhost tests cannot: whether AutoNAT marks a
daemon behind NAT as not reachable, whether DCUtR upgrades a relayed connection
to a direct one through a cone NAT (`path: "punched"`), and that a symmetric
NAT falls back to the relay and still gets its answer.
