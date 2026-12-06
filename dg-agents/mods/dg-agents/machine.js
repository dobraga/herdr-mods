// The machine an agent address belongs to: `vps/t7` is on `vps`, `t7` is on this computer ("").
export const agentMachine = (address) => (address.includes("/") ? address.split("/")[0] : "");

// Keeps the agents on the chosen machine. A non-string (null or unset) means no filter.
export const onMachine = (list, sel) => (typeof sel === "string" ? list.filter((a) => agentMachine(a.address) === sel) : list);
