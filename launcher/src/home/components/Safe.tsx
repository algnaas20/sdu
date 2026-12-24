import { Component, type ComponentChildren } from "preact";

import { forgetAnswers } from "./SaduDashboard/matchFeed";

const AGAIN_MS = 60 * 1000;
/** Cards that stood this long after a failure are well again. */
const STANDS_MS = 15 * 1000;

let broken = false;
/** True while the cards of Home cannot be drawn: a release that starts like this must not be kept (index.ts). */
export const homeBroken = () => broken;

/**
 * Around the cards: when one of them fails, the rest of Home stays. What the services sent last may be the reason, so
 * it is forgotten, an open sheet is closed, and the cards are drawn anew, the first time at once and then once a minute.
 */
export class Safe extends Component<{ children: ComponentChildren; onBroken(): void }, { broken: boolean }> {
  state = { broken: false };
  private failures = 0;
  private timer = 0;

  componentDidCatch(error: unknown) {
    console.error("Sadu cards", error);
    forgetAnswers();
    broken = true;
    this.failures += 1;
    this.setState({ broken: true });
    this.props.onBroken();
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(
      () => {
        this.setState({ broken: false });
        this.timer = window.setTimeout(() => {
          broken = false;
        }, STANDS_MS);
      },
      this.failures > 1 ? AGAIN_MS : 0,
    );
  }

  componentWillUnmount() {
    broken = false;
    window.clearTimeout(this.timer);
  }

  render() {
    return this.state.broken ? null : this.props.children;
  }
}
