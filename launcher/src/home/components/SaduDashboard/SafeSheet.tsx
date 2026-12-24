import { Component, type ComponentChildren } from "preact";

interface SafeSheetProps {
  children: ComponentChildren;
  onBroken(): void;
  open: boolean;
}

/** Around what a sheet shows: when that fails the sheet closes, and the cards behind it stay (Safe.tsx keeps those). */
export class SafeSheet extends Component<SafeSheetProps, { broken: boolean }> {
  state = { broken: false };

  componentDidUpdate(before: SafeSheetProps) {
    // The same card pressed again while its failed sheet still closes: that is a new try.
    if (this.state.broken && this.props.open && !before.open) {
      this.setState({ broken: false });
    }
  }

  componentDidCatch(error: unknown) {
    console.error("Sadu sheet", error);
    this.setState({ broken: true });
    this.props.onBroken();
  }

  render() {
    return this.state.broken ? null : this.props.children;
  }
}
