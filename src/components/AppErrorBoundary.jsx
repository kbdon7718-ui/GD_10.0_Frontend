import { Component } from "react";

import { BrandMark } from "./BrandMark";
import { Button } from "./ui/button";
import { isChunkLoadError, reloadOnce } from "../utils/appResume";

/**
 * Last line of defence: if anything in the app crashes, the vendor sees a
 * clear message and a Reload button instead of a blank white screen.
 */
export class AppErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    // A code file that is missing (the app was updated meanwhile) is fixed by a reload.
    if (isChunkLoadError(error)) reloadOnce("chunk");
    // eslint-disable-next-line no-console
    else console.error("The app crashed", error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="app-auth-shell gt-splash bg-muted" role="alert">
        <BrandMark size="lg" />
        <div className="gt-splash__text">
          <h1 className="gt-splash__title">Something went wrong</h1>
          <p className="gt-muted">Your data is safe. Reload to continue.</p>
        </div>
        <Button onClick={() => window.location.reload()}>Reload</Button>
      </div>
    );
  }
}
