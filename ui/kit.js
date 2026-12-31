import React, { createContext, useContext, useState } from "react";
import {
  View,
  Pressable,
  Text,
  TextInput,
  ScrollView,
  Platform,
} from "react-native";
import Svg, { Polyline, Circle, Path, Line } from "react-native-svg";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import X from "lucide-react-native/icons/x";
import { shift, label } from "../core/dates";
export const C = {
  bg: "#101113",
  card: "#1d1f22",
  field: "#2b2e33",
  border: "#373a40",
  white: "#f6f6f4",
  muted: "#adb2bc",
  green: "#61d6a1",
  blue: "#74acff",
  red: "#ff8863",
  yellow: "#ffd16c",
  purple: "#b59aff",
};
export const palette = [C.blue, C.red, C.yellow, C.green],
  names = ["Energy", "Protein", "Fat", "Carbs"],
  keys = ["kcal", "protein", "fat", "carbs"];
export const Context = createContext(null);
export const useApp = () => useContext(Context);
export const round = (x) => Math.round(x * 10) / 10;
export const fmt = (kg, lbs, precise = false) => {
  if (kg == null) return "—";
  const value = kg * (lbs ? 2.20462262 : 1);
  return (precise ? value.toFixed(2) : round(value)) + (lbs ? " lb" : " kg");
};
export function T({
  children,
  size = 14,
  bold = false,
  color = C.white,
  style,
  ...rest
}) {
  return (
    <Text
      {...rest}
      style={[
        {
          fontSize: size,
          color,
          fontWeight: bold ? "700" : "400",
          letterSpacing: size >= 22 ? -0.7 : 0,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
export function Row({ children, style, gap = 9 }) {
  return (
    <View style={[{ flexDirection: "row", alignItems: "center", gap }, style]}>
      {children}
    </View>
  );
}
export const Fill = ({ children, style }) => (
  <View style={[{ flex: 1 }, style]}>{children}</View>
);
export const H = ({ children }) => (
  <T size={19} bold style={{ marginTop: 12, marginBottom: 1 }}>
    {children}
  </T>
);
export function Tap({ onPress, style, children, disabled, label }) {
  const { run } = useApp();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={() => run(onPress)}
      style={({ pressed }) => [
        style,
        { opacity: disabled ? 0.45 : pressed ? 0.64 : 1 },
      ]}
    >
      {children}
    </Pressable>
  );
}
export function Card({ children, style, onPress }) {
  const Box = onPress ? Tap : View;
  return (
    <Box
      {...(onPress ? { onPress } : {})}
      style={[
        { backgroundColor: C.card, borderRadius: 17, padding: 15, gap: 10 },
        style,
      ]}
    >
      {children}
    </Box>
  );
}
export function Btn({
  children,
  onPress,
  small = false,
  primary = false,
  style,
  danger = false,
  disabled,
}) {
  return (
    <Tap
      onPress={onPress}
      disabled={disabled}
      style={[
        {
          backgroundColor: primary ? C.white : C.field,
          minHeight: small ? 38 : 50,
          paddingHorizontal: small ? 13 : 17,
          paddingVertical: 9,
          borderRadius: small ? 24 : 14,
          alignItems: "center",
          justifyContent: "center",
        },
        style,
      ]}
    >
      <T
        bold
        size={small ? 13 : 15}
        color={danger ? C.red : primary ? C.bg : C.white}
      >
        {children}
      </T>
    </Tap>
  );
}
export function Menu({ icon: Icon, title, sub, onPress, color = C.white }) {
  return (
    <Tap onPress={onPress} style={{ paddingVertical: 9 }}>
      <Row gap={13}>
        {Icon && <Icon size={20} color={color} />}
        <Fill>
          <T bold size={15}>
            {title}
          </T>
          {!!sub && (
            <T style={{ marginTop: 4 }} color={C.muted} size={12}>
              {sub}
            </T>
          )}
        </Fill>
        <ChevronRight size={17} color={C.muted} />
      </Row>
    </Tap>
  );
}
export function Field({
  title,
  value,
  set,
  num = false,
  placeholder,
  style,
  ...props
}) {
  const [focus, focused] = useState(false);
  return (
    <View style={[{ gap: 6 }, style]}>
      {title && (
        <T size={13} color={C.muted}>
          {title}
        </T>
      )}
      <TextInput
        accessibilityLabel={title || placeholder}
        value={String(value ?? "")}
        onChangeText={set}
        onFocus={() => focused(true)}
        onBlur={() => focused(false)}
        placeholder={placeholder}
        placeholderTextColor="#9298a4"
        keyboardType={num ? "decimal-pad" : "default"}
        selectionColor={C.blue}
        maxLength={num ? 10 : 150}
        style={{
          borderWidth: 1,
          borderColor: focus ? C.green : C.border,
          color: C.white,
          fontSize: 16,
          backgroundColor: C.field,
          paddingHorizontal: 12,
          paddingVertical: 11,
          minHeight: 47,
          borderRadius: 11,
        }}
        {...props}
      />
    </View>
  );
}
export function Seg({ options, value, set }) {
  return (
    <Row
      gap={3}
      style={{ backgroundColor: C.field, padding: 4, borderRadius: 14 }}
    >
      {options.map((x) => (
        <Tap
          key={x}
          onPress={() => set(x)}
          style={{
            flex: 1,
            alignItems: "center",
            borderRadius: 11,
            paddingVertical: 10,
            backgroundColor: value === x ? C.white : "transparent",
          }}
        >
          <T bold size={13} color={value === x ? C.bg : C.muted}>
            {x}
          </T>
        </Tap>
      ))}
    </Row>
  );
}
export function Page({ title, children, right, back = false, footer }) {
  const a = useApp();
  return (
    <Fill style={{ backgroundColor: C.bg }}>
      <Row style={{ paddingHorizontal: 17, paddingVertical: 14 }}>
        {back && (
          <Tap
            label="Back"
            onPress={back === true ? a.close : back}
            style={{ padding: 6 }}
          >
            <ChevronLeft color={C.white} />
          </Tap>
        )}
        <Fill>
          <T size={back ? 19 : 25} bold>
            {title}
          </T>
        </Fill>
        {right}
      </Row>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 16,
          gap: 12,
          paddingBottom: 32,
        }}
      >
        {children}
      </ScrollView>
      {footer && (
        <View style={{ padding: 12, gap: 8, backgroundColor: C.bg }}>
          {footer}
        </View>
      )}
    </Fill>
  );
}
export function Dates() {
  const { date, setDate, today } = useApp();
  return (
    <Row>
      <Btn small onPress={() => setDate(shift(date, -1))}>
        ‹ Prev
      </Btn>
      <Fill>
        <Tap onPress={() => setDate(today)}>
          <T style={{ textAlign: "center" }} bold>
            {date === today ? "Today · " : ""}
            {label(date, true)}
          </T>
        </Tap>
      </Fill>
      <Btn small onPress={() => setDate(shift(date, 1))}>
        Next ›
      </Btn>
    </Row>
  );
}
export function Bar({ value, color }) {
  return (
    <View
      style={{
        height: 5,
        borderRadius: 5,
        backgroundColor: C.border,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          width: Math.min(100, Math.max(0, value * 100 || 0)) + "%",
          height: 5,
          backgroundColor: color,
        }}
      />
    </View>
  );
}
export function Macros({ values, targets }) {
  return (
    <Row>
      {keys.map((k, i) => (
        <Fill key={k} style={{ gap: 6 }}>
          <T color={palette[i]} size={12} bold>
            {names[i]}
          </T>
          <T bold size={17}>
            {round(values[k])}
            <T size={11} color={C.muted}>
              {i ? " g" : ""}
            </T>
          </T>
          {targets && (
            <>
              <Bar value={values[k] / targets[k]} color={palette[i]} />
              <T size={11} color={C.muted}>
                of {targets[k]}
              </T>
            </>
          )}
        </Fill>
      ))}
    </Row>
  );
}
export function Graph({ values, measurements, color = C.green, height = 88 }) {
  const data = values.concat(measurements || []).filter(Number.isFinite);
  if (!data.length)
    return (
      <View style={{ height, justifyContent: "center" }}>
        <T color={C.muted} size={12}>
          No entries yet
        </T>
      </View>
    );
  const min = Math.min(...data),
    max = Math.max(...data);
  const point = (x, i) =>
    !Number.isFinite(x)
      ? null
      : [
          6 + (i * 288) / Math.max(1, values.length - 1),
          max === min ? 50 : 88 - (76 * (x - min)) / (max - min),
        ];
  const pts = values.map(point);
  const lines = pts
    .map((p) => (p ? p.join(",") : "|"))
    .join(" ")
    .split("|");
  return (
    <Svg
      width="100%"
      height={height}
      viewBox="0 0 300 100"
      preserveAspectRatio="none"
    >
      {[12, 50, 88].map((y) => (
        <Line
          key={y}
          x1={0}
          y1={y}
          x2={300}
          y2={y}
          stroke={C.border}
          strokeDasharray="4 5"
        />
      ))}
      {lines.map((p, i) =>
        p.trim().includes(" ") ? (
          <Polyline
            key={i}
            points={p.trim()}
            stroke={color}
            fill="none"
            strokeWidth={3}
          />
        ) : null,
      )}
      {pts.map(
        (p, i) =>
          p &&
          (!measurements || (!pts[i - 1] && !pts[i + 1])) && (
            <Circle key={i} cx={p[0]} cy={p[1]} r={3} fill={color} />
          ),
      )}
      {measurements
        ?.map(point)
        .map(
          (p, i) =>
            p && (
              <Circle
                key={"scale" + i}
                cx={p[0]}
                cy={p[1]}
                r={values.length > 90 ? 1.3 : 2.6}
                fill={C.green}
              />
            ),
        )}
    </Svg>
  );
}
export function Ring({ value, size = 116, children }) {
  return (
    <View
      style={{
        height: size,
        width: size,
        alignItems: "center",
        justifyContent: "center",
        alignSelf: "center",
      }}
    >
      <Svg
        style={{ position: "absolute" }}
        width={size}
        height={size}
        viewBox="0 0 120 120"
      >
        <Circle
          cx={60}
          cy={60}
          r={54}
          stroke={C.border}
          strokeWidth={6}
          fill="none"
        />
        <Circle
          cx={60}
          cy={60}
          r={54}
          stroke={C.green}
          strokeWidth={6}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={[339.29, 339.29]}
          strokeDashoffset={339.29 * (1 - Math.min(1, Math.max(0, value || 0)))}
          transform="rotate(-90 60 60)"
        />
      </Svg>
      {children}
    </View>
  );
}
export const Hint = ({ children }) => (
  <T size={13} color={C.muted} style={{ lineHeight: 19 }}>
    {children}
  </T>
);
