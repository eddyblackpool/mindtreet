"use client";
import { Fragment } from "react";
import { Handle, Position, useNodeConnections, useNodeId } from "@xyflow/react";
/** Keep both ports mounted so edges can change sides during a drag. */
export function TreeHandles({ color }: { color: string }) {
  const nodeId = useNodeId();
  const connections = useNodeConnections();
  return <>{(["left", "right"] as const).map((side) => {
    const position = side === "left" ? Position.Left : Position.Right;
    const connected = connections.some((connection) =>
      (connection.source === nodeId && connection.sourceHandle === side) ||
      (connection.target === nodeId && connection.targetHandle === side)
    );
    return <Fragment key={side}>
      <Handle id={side} type="target" position={position} isConnectable={false} style={{ background: color, opacity: 0 }} />
      <Handle id={side} type="source" position={position} isConnectable={false} style={{ background: color, opacity: connected ? 1 : 0 }} />
    </Fragment>;
  })}</>;
}
