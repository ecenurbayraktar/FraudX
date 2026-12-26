import { Component, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "./DataState";

/** Keeps navigation usable when a page fails to render or its code fails to load. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <EmptyState title="This page could not be displayed" action={<Button variant="outline" size="sm" className="mt-2" onClick={() => location.reload()}>Reload the page</Button>}>
        The other pages still work.
      </EmptyState>
    );
  }
}
