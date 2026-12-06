// The machine an agent address belongs to: `vps/t7` is on `vps`, `t7` is on this computer ("").
export const agentMachine = (address) => (address.includes("/") ? address.split("/")[0] : "");

// Keeps the agents on the chosen machine. A non-string (null or unset) means no filter.
export const onMachine = (list, sel) => (typeof sel === "string" ? list.filter((a) => agentMachine(a.address) === sel) : list);

// Prefixes native sub-agent index keys with the machine, to match Herdr's remote addresses (`vps/t7`).
export const nativeOn = (index, sel) => (typeof sel === "string" && sel ? Object.fromEntries(Object.entries(index ?? {}).map(([k, v]) => [`${sel}/${k}`, v])) : index ?? {});
