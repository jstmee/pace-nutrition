import React, { useMemo, useRef, useState, useEffect } from "react";
import { View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { C, T, Row, Tap, Fill } from "./kit";
import { moveWindow, viewport } from "../core/chartWindow";

export function useChartWindow(total, initial = total, key = "", onChange) {
  const id = [total, initial, key].join("/");
  const [saved, save] = useState(null);
  useEffect(() => {
    save((prev) => (prev?.id === id ? prev : null));
  }, [id]);
  const base = viewport(total, initial);
  const window = saved?.id === id ? saved : base;
  const current = useRef();
  function update(next) {
    if (
      next.start === current.current.window.start &&
      next.count === current.current.window.count
    )
      return;
    current.current.window = next;
    save({ ...next, id });
    onChange?.();
  }
  current.current = { window, total, update };
  const width = useRef(1);
  const gesture = useMemo(() => {
    // One shared starting window for every update within this gesture.
    const start = {};
    const pan = Gesture.Pan()
      .runOnJS(true)
      .maxPointers(1)
      .activeOffsetX([-7, 7])
      .failOffsetY([-10, 10])
      .onStart(() => {
        start.origin = current.current.window;
      })
      .onUpdate((e) => {
        const c = current.current;
        c.update(
          moveWindow(
            c.total,
            start.origin ?? c.window,
            1,
            0,
            e.translationX / width.current,
          ),
        );
      });
    const pinch = Gesture.Pinch()
      .runOnJS(true)
      .onStart((e) => {
        start.origin = current.current.window;
        start.anchor = e.focalX / width.current;
      })
      .onUpdate((e) => {
        const c = current.current;
        c.update(
          moveWindow(
            c.total,
            start.origin ?? c.window,
            e.scale,
            start.anchor ?? 0.5,
            e.focalX / width.current - (start.anchor ?? 0.5),
          ),
        );
      });
    return Gesture.Race(pinch, pan);
  }, []);
  return {
    ...window,
    total,
    gesture,
    width,
    reset: () => update(base),
    zoom: (factor) => update(moveWindow(total, window, factor)),
    pan: (direction) =>
      update(moveWindow(total, window, 1, 0, -direction * 0.75)),
  };
}
export function ChartTouch({ zoom, children, inset = 0 }) {
  return (
    <GestureDetector gesture={zoom.gesture} touchAction="pan-y">
      <View
        collapsable={false}
        onLayout={(e) => {
          zoom.width.current = Math.max(1, e.nativeEvent.layout.width - inset);
        }}
      >
        {children}
      </View>
    </GestureDetector>
  );
}
export function ZoomControls({ zoom }) {
  if (zoom.total < 2) return null;
  function button(label, text, action, disabled) {
    return (
      <Tap
        label={label}
        onPress={action}
        disabled={disabled}
        style={{
          width: 40,
          height: 40,
          backgroundColor: C.field,
          borderRadius: 20,
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <T size={20}>{text}</T>
      </Tap>
    );
  }
  return (
    <Row gap={5} style={{ marginTop: 8 }}>
      {button("Earlier dates", "‹", () => zoom.pan(-1), zoom.start === 0)}
      {button("Zoom out", "−", () => zoom.zoom(0.5), zoom.count >= zoom.total)}
      <Fill>
        <Tap
          label="Reset chart"
          onPress={zoom.reset}
          style={{
            minHeight: 40,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <T size={13} color={C.green}>
            Reset
          </T>
        </Tap>
      </Fill>
      {button("Zoom in", "+", () => zoom.zoom(2), zoom.count <= 2)}
      {button(
        "Later dates",
        "›",
        () => zoom.pan(1),
        zoom.start + zoom.count >= zoom.total,
      )}
    </Row>
  );
}
export function ZoomSeries({ values, children, controls = false }) {
  const zoom = useChartWindow(values.length);
  if (values.length < 2) return children(values, 0);
  return (
    <>
      <ChartTouch zoom={zoom}>
        {children(
          values.slice(zoom.start, zoom.start + zoom.count),
          zoom.start,
        )}
      </ChartTouch>
      {controls && <ZoomControls zoom={zoom} />}
    </>
  );
}
