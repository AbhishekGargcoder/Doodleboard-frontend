import { useEffect, useState, type FormEvent } from "react";
import { io, type Socket } from "socket.io-client";
import Canvas from "./Canvas";
import "./App.css";
import type { ClientToServerEvents, ServerToClientEvents, Shape } from "./types";

const socket = io(import.meta.env.VITE_SOCKET_URL ?? "http://localhost:3000" ) as Socket<ServerToClientEvents, ClientToServerEvents>;
type Room = {
  roomId: string;
  shapes: Shape[];
};

function Mark({ small = false }: { small?: boolean }) {
  return (
    <span className={`brand-mark${small ? " brand-mark--small" : ""}`} aria-hidden="true">
      <svg viewBox="0 0 32 32" fill="none">
        <path d="M7 8.5 16 5l9 4.5-2 14-8 4-9-5L7 8.5Z" fill="currentColor" />
        <path d="m11 18 3.2-7.5 2.4 6 3.4-3.5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="m7 8.5 9 5 9-4" stroke="white" strokeOpacity=".7" strokeWidth="1.5" />
      </svg>
    </span>
  );
}

function PreviewSketch() {
  return (
    <div className="preview-card" aria-hidden="true">
      <div className="preview-toolbar">
        <span className="preview-tool preview-tool--active"><span className="preview-cursor" /></span>
        <span className="preview-tool"><span className="preview-rectangle" /></span>
        <span className="preview-tool"><span className="preview-circle" /></span>
        <span className="preview-tool"><span className="preview-line" /></span>
        <span className="preview-divider" />
        <span className="preview-color preview-color--coral" />
        <span className="preview-color preview-color--blue" />
        <span className="preview-color preview-color--green" />
      </div>
      <div className="preview-canvas">
        <div className="sketch-note">
          <span className="sketch-sparkle">✳</span>
          <strong>Big ideas<br />start here.</strong>
          <span className="sketch-underline" />
        </div>
        <div className="sketch-sun"><span /></div>
        <div className="sketch-plant"><i /><i /><i /><b /></div>
        <svg className="sketch-arrow" viewBox="0 0 108 70" fill="none">
          <path d="M5 57C30 60 43 40 56 24 68 9 84 7 99 14m0 0-13-8m13 8-11 11" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="sketch-caption">you + your team</span>
        <div className="sketch-collaborator sketch-collaborator--one">J</div>
        <div className="sketch-collaborator sketch-collaborator--two">A</div>
      </div>
      <div className="preview-footer">
        <span><i /> Everyone is in sync</span>
        <span className="preview-zoom">100%</span>
      </div>
      <span className="preview-sticker preview-sticker--top">✦</span>
      <span className="preview-sticker preview-sticker--bottom">↗</span>
    </div>
  );
}

export default function App() {
  const [room, setRoom] = useState<Room | null>(null);
  const [joinId, setJoinId] = useState("");
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(socket.connected);

  useEffect(() => {
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
    };
  }, []);

  const createRoom = () => {
    setError("");
    socket.emit("create-room", (res) => {
      if (res.ok) setRoom({ roomId: res.roomId, shapes: res.shapes });
      else setError(res.error || "Couldn't create a room. Please try again.");
    });
  };

  const joinRoom = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const roomCode = joinId.trim().toUpperCase();
    if (!roomCode) {
      setError("Enter a room code to join.");
      return;
    }

    setError("");
    socket.emit("join-room", roomCode, (res) => {
      if (res.ok) setRoom({ roomId: res.roomId, shapes: res.shapes });
      else setError(res.error || "We couldn't find that room. Check the code and try again.");
    });
  };

  const leaveRoom = () => {
    if (!room) return;
    socket.emit("leave-room", room.roomId);
    setRoom(null);
  };

  if (room) {
    return (
      <Canvas
        roomId={room.roomId}
        initialShapes={room.shapes}
        socket={socket}
        onLeave={leaveRoom}
        connected={connected}
      />
    );
  }

  return (
    <main className="landing-page">
      <nav className="landing-nav">
        <a className="brand" href="#" aria-label="Doodleboard home">
          <Mark />
          <span>doodleboard<span className="brand-period">.</span></span>
        </a>
        <div className={`connection-pill${connected ? " is-connected" : ""}`}>
          <span className="connection-dot" />
          {connected ? "All systems ready" : "Connecting to workspace"}
        </div>
      </nav>

      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-star">✳</span> YOUR IDEAS, IN FULL COLOR</div>
          <h1>Make room<br />for <span>big ideas.</span></h1>
          <p className="hero-description">
            A little space to think out loud. Sketch, dream, and build together — wherever your team is.
          </p>
          <div className="room-actions">
            <button className="button button--primary" onClick={createRoom} type="button">
              <span>Start a new board</span><span className="button-arrow" aria-hidden="true">↗</span>
            </button>
            <form className="join-form" onSubmit={joinRoom}>
              <label className="sr-only" htmlFor="room-code">Room code</label>
              <span className="join-hash" aria-hidden="true">#</span>
              <input
                id="room-code"
                autoComplete="off"
                placeholder="Have a room code?"
                value={joinId}
                onChange={(event) => {
                  setJoinId(event.target.value);
                  if (error) setError("");
                }}
              />
              <button type="submit" aria-label="Join room" title="Join room">→</button>
            </form>
            {error && <p className="form-error" role="alert">{error}</p>}
          </div>
          <div className="hero-footnote"><span className="footnote-icon">↳</span> No sign-up, no setup. Just start drawing.</div>
        </div>
        <div className="hero-art">
          <div className="art-blob art-blob--one" />
          <div className="art-blob art-blob--two" />
          <PreviewSketch />
          <div className="floating-note">
            <span className="floating-note-icon">✎</span>
            <span><strong>Good ideas</strong><br />are better shared.</span>
          </div>
          <span className="art-doodle art-doodle--star">✳</span>
          <span className="art-doodle art-doodle--dot">·</span>
        </div>
      </section>

      <section className="feature-strip" aria-label="Board features">
        <div className="feature-item"><span className="feature-icon feature-icon--coral">⌁</span><span><strong>Draw it out</strong><small>Simple tools, endless ideas</small></span></div>
        <div className="feature-item"><span className="feature-icon feature-icon--blue">◎</span><span><strong>Think together</strong><small>Live boards, shared in a click</small></span></div>
        <div className="feature-item"><span className="feature-icon feature-icon--yellow">↗</span><span><strong>Keep it playful</strong><small>Messy first drafts welcome</small></span></div>
        <div className="feature-note">Made for the “what if?” moments <span>✦</span></div>
      </section>
      <footer className="landing-footer">
        <span><Mark small /> A shared little corner of the internet.</span>
        <span>Think freely. Draw freely.</span>
      </footer>
    </main>
  );
}
