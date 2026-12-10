export type PenShape = {
  id: string;
  type: "pen";
  color: string;
  points: [number, number][];
};

export type GeometricShape = {
  id: string;
  type: "rectangle" | "ellipse" | "line";
  color: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
};

export type TextShape = { 
  id: string;
  type: "text"; 
  color: string; 
  x: number; 
  y: number; 
  text: string 
}

export type Shape = PenShape | GeometricShape | TextShape;

export type RoomResponse =
  | { ok: true; roomId: string; shapes: Shape[] }
  | { ok: false; error: string };

export type ServerToClientEvents = {
  "draw-shape": (payload: { senderId: string; shape: Shape }) => void;
  "preview-shape": (payload: { senderId: string; shape: Shape | null }) => void;
  "undo-shape": (payload: { senderId: string }) => void;
  "clear-canvas": (payload: { roomId: string }) => void;
};

export type ClientToServerEvents = {
  "create-room": (callback: (response: RoomResponse) => void) => void;
  "join-room": (roomId: string, callback: (response: RoomResponse) => void) => void;
  "leave-room": (roomId: string) => void;
  "preview-shape": (payload: { roomId: string; shape: Shape | null }) => void;
  "draw-shape": (payload: { roomId: string; shape: Shape }) => void;
  "undo-shape": (payload: { roomId: string }) => void;
  "clear-canvas": (payload: { roomId: string }) => void;
};