// Herd (dg-herd): the agent parts of the Chat layout, one mod with three roles chosen by the block's props().role.
//   list (default): the Chat panel of the side bar (list.js): your projects on the selected machine, most urgent first.
//   header: the centre header above the tab bar (header.js): the active tab's agent, state, branch, PR and machine.
//   new: the new-agent popover (openOverlay with props {role: "new", space}); new-agent.js (agent, project, model, prompt; launch.js decides the command).
// Under `herdr-app check` (checking()) no timer starts and nothing is read.

import { View, div } from "gpui-kit";
import { props } from "herdr";
import { List } from "./list.js";
import { Header } from "./header.js";
import { New } from "./new-agent.js";

export default class Herd extends View {
  init(_props, cx) {
    this.role = props()?.role ?? "list";
    if (this.role === "header") this.part = new Header(cx);
    else if (this.role === "new") this.part = new New(cx);
    else this.part = new List(cx);
  }

  close() {
    this.part?.close?.();
  }

  render() {
    return this.part ? this.part.render() : div();
  }
}
