import * as React from "react";

import { ErrorState } from "./error-state";

function getComponentTrace(componentStack) {
  return String(componentStack || "")
    .split("\n")
    .map((line) => line.trim().replace(/^at\s+/, "").split(/[\s(]/)[0])
    .filter(Boolean)
    .slice(0, 8);
}

function SectionFallback({ sectionName, onRetry }) {
  return (
    <ErrorState
      title={`${sectionName} could not be displayed`}
      error="This section encountered an unexpected problem. Other sections are still available."
      onRetry={onRetry}
      retryLabel={`Retry ${sectionName}`}
      data-slot="business-section-fallback"
    />
  );
}

class SectionErrorBoundary extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    // Log structural diagnostics only. Error messages, props, API payloads, and
    // the Error object are intentionally excluded because they may contain data.
    console.error("Business section render failure", {
      section: this.props.sectionName,
      errorType: error?.name || "Error",
      componentTrace: getComponentTrace(info?.componentStack),
    });
  }

  componentDidUpdate(previousProps) {
    if (this.state.failed && previousProps.resetKey !== this.props.resetKey) {
      this.setState({ failed: false });
    }
  }

  retry = () => {
    this.setState({ failed: false });
  };

  render() {
    if (this.state.failed) {
      return <SectionFallback sectionName={this.props.sectionName} onRetry={this.retry} />;
    }
    return this.props.children;
  }
}
export function BusinessSectionBoundary({
  children,
  resetKey,
  sectionName = "Business section",
}) {
  return (
    <SectionErrorBoundary resetKey={resetKey} sectionName={sectionName}>
      {children}
    </SectionErrorBoundary>
  );
}

export { SectionFallback };