import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import type { Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents, Shape } from "./types";

type Tool = Shape["type"];  

const TOOLS: Tool[] = ["pen", "rectangle", "ellipse", "line","text"];
const COLORS = [
  { value: "#ef6d5b", name: "Coral" },
  { value: "#4b78d1", name: "Blue" },
  { value: "#49a984", name: "Green" },
  { value: "#f0b747", name: "Yellow" },
  { value: "#292b36", name: "Ink" },
];

const toolLabels: Record<Tool, string> = {
  pen: "Free draw",
  rectangle: "Rectangle",
  ellipse: "Ellipse",
  line: "Line",
  text : "Text",
};
const LOGICAL_WIDTH = 600;
const LOGICAL_HEIGHT = 400;

// assign fxn to draw each shape type
const drawers: Record<Tool, (ctx: CanvasRenderingContext2D, shape: Shape) => void> = {
  pen(ctx, shape) {
    if (shape.type !== "pen") return;
    const { points } = shape;
    if (!points.length) return;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    if (points.length === 1) {
      ctx.lineTo(points[0][0] + 0.01, points[0][1]);
    } else {
      for (let i = 1; i < points.length - 1; i++) {
        const midX = (points[i][0] + points[i + 1][0]) / 2;
        const midY = (points[i][1] + points[i + 1][1]) / 2;
        ctx.quadraticCurveTo(points[i][0], points[i][1], midX, midY);
      }
      const last = points[points.length - 1];
      ctx.lineTo(last[0], last[1]);
    }
    ctx.stroke();
  },
  rectangle(ctx, shape) {
    if (shape.type === "pen" || shape.type==="text") return;
    const { x1, y1, x2, y2 } = shape;
    ctx.beginPath();
    // ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
    ctx.roundRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1),15);
    ctx.stroke();

  },
  ellipse(ctx, shape) {
    if (shape.type === "pen" || shape.type==="text") return;
    const { x1, y1, x2, y2 } = shape;
    ctx.beginPath();
    ctx.ellipse((x1 + x2) / 2, (y1 + y2) / 2, Math.abs(x2 - x1) / 2, Math.abs(y2 - y1) / 2, 0, 0, Math.PI * 2);
    ctx.stroke();
  },
  line(ctx, shape) {
    if (shape.type === "pen" || shape.type==="text") return;
    const { x1, y1, x2, y2 } = shape;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  },
  text(ctx, shape) {
  if (shape.type !== "text") return;
  ctx.font = "20px sans-serif";
  ctx.textBaseline = "top";
  ctx.fillStyle = shape.color;
  shape.text.split("\n").forEach((line, i) => ctx.fillText(line, shape.x, shape.y + i * 24));
},  
};

function drawShape(ctx: CanvasRenderingContext2D, shape: Shape, isPreview = false) {
  ctx.save();
  ctx.strokeStyle = shape.color;
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  if (isPreview && shape.type !== "pen") {
    ctx.globalAlpha = 0.6;
    ctx.stroke();
  }
  drawers[shape.type](ctx, shape); // call the appropriate drawer function based on shape type
  ctx.restore();
}

function ToolIcon({ name }: { name: Tool }) {
  const common = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round",
    strokeLinejoin: "round",
  } as const;
  const paths = {
    pen: <><path d="m5 17 9-9 4 4-9 9-5 1 1-5Z" {...common} /><path d="m12 10 4 4M5 17l4 4" {...common} /></>,
    rectangle: <rect x="5" y="6" width="14" height="12" rx="2" {...common} />,
    ellipse: <ellipse cx="12" cy="12" rx="7" ry="5.5" {...common} />,
    line: <path d="m5 18 14-12" {...common} />,
    text: <path d="M6 7V5h12v2M12 5v14M9 19h6" {...common} />,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true">{paths[name]}</svg>;
}

function BrandMark() {
  return (
    <span className="brand-mark brand-mark--small" aria-hidden="true">
      <svg viewBox="0 0 32 32" fill="none">
        <path d="M7 8.5 16 5l9 4.5-2 14-8 4-9-5L7 8.5Z" fill="currentColor" />
        <path d="m11 18 3.2-7.5 2.4 6 3.4-3.5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="m7 8.5 9 5 9-4" stroke="white" strokeOpacity=".7" strokeWidth="1.5" />
      </svg>
    </span>
  );
}

type CanvasProps = {
  roomId: string;
  initialShapes: Shape[];
  socket: Socket<ServerToClientEvents, ClientToServerEvents>;
  onLeave: () => void;
  connected: boolean;
};

export default function Canvas({ roomId, initialShapes, socket, onLeave, connected }: CanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const shapes = useRef([...initialShapes]);
  const current = useRef<Shape | null>(null);
  const remotePreviews = useRef(new Map<string, Shape>());
  const lastSent = useRef(0);
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState(COLORS[0].value);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState<{ x: number; y: number; scale: number; color: string } | null>(null);

  const commitText = () => {
    const text = textRef.current?.value ?? "";
    if (draft && text.trim()) {
      const shape: Shape = { id: crypto.randomUUID(), type: "text", color: draft.color, x: draft.x, y: draft.y, text };
      shapes.current.push(shape);
      redraw();
      socket.emit("draw-shape", { roomId, shape });
    }
    setDraft(null);
  };

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    shapes.current.forEach((shape) => drawShape(ctx, shape));
    remotePreviews.current.forEach((shape) => drawShape(ctx, shape, true));
    if (current.current) drawShape(ctx, current.current, true);
  }, []);

  useEffect(() => {
    redraw();
    const onRemoteShape = ({ senderId, shape }: { senderId: string; shape: Shape }) => {
      shapes.current.push(shape);
      remotePreviews.current.delete(senderId);
      redraw();
    };
    const onRemotePreview = ({ senderId, shape }: { senderId: string; shape: Shape | null }) => {
      if (shape) remotePreviews.current.set(senderId, shape);
      else remotePreviews.current.delete(senderId);
      redraw();
    };
    const onRemoteUndo = () => {
      shapes.current.pop();
      redraw();
    };
    const onClearCanvas = () => {
      shapes.current = [];
      redraw();
    }

    socket.on("draw-shape", onRemoteShape);
    socket.on("preview-shape", onRemotePreview);
    socket.on("undo-shape", onRemoteUndo);
    socket.on("clear-canvas", onClearCanvas);

    return () => {
      socket.off("draw-shape", onRemoteShape);
      socket.off("preview-shape", onRemotePreview);
      socket.off("undo-shape", onRemoteUndo);
      socket.off("clear-canvas", onClearCanvas);
    };
  }, [roomId, socket, redraw]);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resizeCanvas = () => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pixelWidth = Math.round(rect.width * dpr);
      const pixelHeight = Math.round(rect.height * dpr);
      if (canvas.width === pixelWidth && canvas.height === pixelHeight) return;

      canvas.width = pixelWidth;
      canvas.height = pixelHeight;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(
        pixelWidth / LOGICAL_WIDTH, 0,
        0, pixelHeight / LOGICAL_HEIGHT,
        0, 0,
      );
      redraw();
    };

    const observer = new ResizeObserver(resizeCanvas);
    observer.observe(canvas);
    resizeCanvas();
    return () => observer.disconnect();
  }, [redraw]);
  
  const getPos = (event: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
      return {
    x: ((event.clientX - rect.left) / rect.width) * LOGICAL_WIDTH,
    y: ((event.clientY - rect.top) / rect.height) * LOGICAL_HEIGHT,
  };
  };

  const handlePointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (tool === "text") {
        event.preventDefault();
        if (draft) {
          textRef.current?.blur();
          return;
        }
        const { x, y } = getPos(event);
        setDraft({ x, y, color, scale: canvas.getBoundingClientRect().width / LOGICAL_WIDTH });
        return;
    }
    canvas.setPointerCapture(event.pointerId);
    const position = getPos(event);
    const base = { id: crypto.randomUUID(), type: tool, color };
    current.current = tool === "pen"
      ? { ...base, type: "pen", points: [[position.x, position.y]] }
      : { ...base, type: tool, x1: position.x, y1: position.y, x2: position.x, y2: position.y };
  };

  const extendShape = (shape: Shape, position: { x: number; y: number }) => {
    if (shape.type === "pen") {
      const last = shape.points[shape.points.length - 1];
      if (Math.hypot(position.x - last[0], position.y - last[1]) >= 2 && shape.points.length < 5000) {
        shape.points.push([position.x, position.y]);
      }
    } else if (shape.type !== "text") {
      shape.x2 = position.x;
      shape.y2 = position.y;
    }
  };

  const handlePointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const shape = current.current;
    if (!shape) return;
    extendShape(shape, getPos(event));
    redraw();
    const now = Date.now();
    if (now - lastSent.current > 30) {
      socket.emit("preview-shape", { roomId, shape });
      lastSent.current = now;
    }
  };

  const handlePointerUp = (event: PointerEvent<HTMLCanvasElement>) => {
    const shape = current.current;
    if (!shape) return;
    extendShape(shape, getPos(event));
    current.current = null;
      redraw();
    shapes.current.push(shape);
    redraw();
    socket.emit("draw-shape", { roomId, shape });
  };

  const handleUndo = () => {
    socket.emit("undo-shape", { roomId });
  };
  const handleClearCanvas = ()=>{
    if(!shapes.current.length) return; // if already cleared-off
    shapes.current = [];
    redraw();
    socket.emit("clear-canvas", { roomId });
  }

  return (
    <main className="workspace">
      <header className="workspace-header">
        <a className="brand workspace-brand" href="#" aria-label="Doodleboard home">
          <BrandMark />
          <span>doodleboard<span className="brand-period">.</span></span>
        </a>
        <div className="workspace-room">
          <span className="workspace-room-label">YOUR SHARED BOARD</span>
          <span className="workspace-room-id">#{roomId}</span>
        </div>
        <div className="workspace-header-actions">
          <span className={`connection-pill workspace-connection${connected ? " is-connected" : ""}`}>
            <span className="connection-dot" />{connected ? "Connected" : "Reconnecting"}
          </span>
          <button className="button button--quiet leave-button" type="button" onClick={onLeave}>Leave board <span aria-hidden="true">↗</span></button>
        </div>
      </header>

      <section className="workspace-content">
        <div className="workspace-intro">
          <div>
            <div className="eyebrow workspace-eyebrow"><span className="eyebrow-star">✳</span> A SPACE TO THINK OUT LOUD</div>
            <h1>Let the ideas <span>flow.</span></h1>
          </div>
          <p>Every great idea starts as a little scribble.<br />Make yours together.</p>
        </div>

        <div className="board-card">
          <div className="board-toolbar">
            <div className="tool-group" role="toolbar" aria-label="Drawing tools">
              {TOOLS.map((name) => (
                <button
                  key={name}
                  type="button"
                  className={`tool-button${tool === name ? " is-active" : ""}`}
                  onClick={() => setTool(name)}
                  title={toolLabels[name]}
                >
                  <ToolIcon name={name} />
                </button>
              ))}
            </div>
            <span className="toolbar-divider" />
            <div className="color-group" role="group">
              {COLORS.map((swatch) => (
                <button
                  key={swatch.value}
                  type="button"
                  className={`color-button${color === swatch.value ? " is-active" : ""}`}
                  style={{
                    backgroundColor: swatch.value,
                    outlineColor: color === swatch.value ? swatch.value : "transparent",
                  }}
                  onClick={() => setColor(swatch.value)}
                  title={swatch.name}
                />
              ))}
            </div>
            <div className="toolbar-spacer" />
            <button className="undo-button" type="button" onClick={handleClearCanvas} aria-label="Undo last shape" title="Undo last shape">
              <svg viewBox="0 0 24 24"fill="none"stroke="currentColor"strokeWidth="1.7"strokeLinecap="round"strokeLinejoin="round">
                <path d="M3 6h18" />
                <path d="M8 6V4h8v2" />
                <path d="M19 6l-1 14H6L5 6" />
                <path d="M10 11v5M14 11v5" />
              </svg>
              <span>Clear</span>
            </button><button className="undo-button" type="button" onClick={handleUndo} aria-label="Undo last shape" title="Undo last shape">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 5 10l4-4M5 10h8a6 6 0 0 1 0 12h-2" /></svg>
              <span>Undo</span>
            </button>
          </div>
          <div className="canvas-stage">
            <div className="canvas-grid " aria-hidden="true" />
            <canvas
              className="board"
              ref={canvasRef}
              width={600}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{ cursor: "crosshair" }}
            />
            {draft && (
          <textarea
            ref={textRef}
            autoFocus
            wrap="soft"
            rows={2}
            maxLength={500}
            onBlur={commitText}
            onKeyDown={(e) => e.key === "Escape" && e.currentTarget.blur()}
            style={{
              position: "absolute",
              left: `${(draft.x / LOGICAL_WIDTH) * 100}%`,
              top: `${(draft.y / LOGICAL_HEIGHT) * 100}%`,
              font: `${20 * draft.scale}px/1.2 sans-serif`,
              color: draft.color,
              background: "transparent",
              border: "none",
              outline: "1px dashed #aaa",
              padding: 0,
              resize: "none",
              zIndex: 5,
              overflow: "hidden",
              minHeight:"60px"
            }}
          />
        )}
            <div className="canvas-hint" aria-hidden="true"><span>✦</span> A blank canvas is full of possibilities</div>
          </div>
          <footer className="board-footer">
            <span><i className="live-dot" /> Live collaboration is on</span>
            <span className="board-footer-tip">Pick a tool and let your hand do the thinking <span aria-hidden="true">↗</span></span>
          </footer>
        </div>
        <div className="workspace-bottom-note"><span>✳</span> Bring your best ideas — and your roughest sketches.</div>
      </section>
    </main>
  );
}
