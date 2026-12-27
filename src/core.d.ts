/**
 * Type declarations for 'swiftui-for-web/core': the full library without
 * Charts. 'swiftui-for-web' (src/index.d.ts) re-exports all of this plus
 * 'swiftui-for-web/charts'.
 */
/**
 * SwiftUI-For-Web TypeScript Declarations
 * Provides IDE auto-completion and IntelliSense support
 *
 * @module swiftui-for-web
 * @version 0.1.0
 */

// =============================================================================
// Core Types
// =============================================================================

/**
 * A reactive source that views and style modifiers accept directly in place
 * of a thunk (#52): `Text(count)`, `.opacity(isVisible)`.
 */
export type Signal<T> = State<T> | Binding<T>;

/**
 * A view: what every view function returns, with the shared modifiers.
 * Built-in views are immutable descriptors (each modifier returns a new
 * view). As a class, `View` is the deprecated base of user-defined class
 * views (`class MyView extends View { body() { ... } }`), whose modifiers
 * mutate and return `this`.
 */
export class View {
  /** Apply a custom modifier */
  modifier(mod: ViewModifier): this;

  // Layout Modifiers
  /** Add padding around the view */
  padding(value?: number | EdgeInsets | Signal<number | EdgeInsets>): this;
  /** Set explicit width and/or height */
  frame(options: FrameOptions | Signal<FrameOptions>): this;

  // Style Modifiers
  /** Set the foreground (text/icon) color */
  foregroundColor(color: Color | string | Signal<Color | string>): this;
  /** Set the background color or view */
  background(color: Color | string | View | Signal<Color | string>): this;
  /** Set the font style */
  font(font: Font | Signal<Font>): this;
  /** Set opacity (0.0 - 1.0) */
  opacity(value: number | Signal<number>): this;
  /** Round the corners */
  cornerRadius(radius: number | Signal<number>): this;
  /** Add a border */
  border(color: Color | string, width?: number): this;
  /** Add a shadow */
  shadow(options?: ShadowOptions | Signal<ShadowOptions>): this;
  /** Clip to a shape */
  clipShape(shape: Shape): this;
  /**
   * Mask the view with a shape (clip-path) or a gradient (mask-image).
   * SwiftUI's label order is `mask(alignment:_:)`; here the mask comes first.
   * @see https://developer.apple.com/documentation/swiftui/view/mask(alignment:_:)
   */
  mask(mask: Shape | View | 'circle' | 'ellipse' | 'capsule' | 'rectangle', alignment?: string): this;
  /**
   * The shape that receives taps. The whole frame becomes hit-testable; a
   * rounded shape rounds the hit area. A rectangle never clips drawing.
   * @see https://developer.apple.com/documentation/swiftui/view/contentshape(_:eofill:)
   */
  contentShape(shape: Shape | string, eoFill?: boolean): this;

  // Event Modifiers
  /** Handle tap/click events */
  onTapGesture(action: () => void): this;
  /** Called when view appears */
  onAppear(action: () => void): this;
  /** Called when view disappears */
  onDisappear(action: () => void): this;
  /** Run when the observed value changes */
  onChange<T>(of: T | Binding<T> | (() => T), action: (oldValue: T, newValue: T) => void): this;
  /** Run when the observed value changes, optionally including the initial value */
  onChange<T>(of: T | Binding<T> | (() => T), options: OnChangeOptions, action: (oldValue: T, newValue: T) => void): this;
  /**
   * Run asynchronous work for as long as the view is on screen. The action
   * starts when the view appears and is cancelled when it disappears.
   *
   * The action receives an `AbortSignal`, the JavaScript counterpart of Swift
   * task cancellation: `signal.aborted` is `Task.isCancelled`, and
   * `signal.throwIfAborted()` is `Task.checkCancellation()`. Pass it to
   * `fetch`, and check it after any other `await` before writing state.
   *
   * @see https://developer.apple.com/documentation/swiftui/view/task(priority:_:)
   *
   * @example
   * List(...).task(async (signal) => {
   *   const response = await fetch('/index.json', { signal });
   *   items.value = await response.json();
   * })
   */
  task(action: TaskAction): this;
  /**
   * Run asynchronous work that restarts when `id` changes: the running action
   * is cancelled and a new one starts. `id` is a value, a `State` or
   * `Binding`, or a getter that reads state; values are compared with
   * `Object.is`, like `onChange`.
   *
   * @see https://developer.apple.com/documentation/swiftui/view/task(id:priority:_:)
   *
   * @example
   * Text(() => summary.value).task({ id: () => query.value }, async (signal) => {
   *   const results = await search(query.value, signal);
   *   if (!signal.aborted) summary.value = describe(results);
   * })
   */
  task<T>(options: TaskOptions<T>, action: TaskAction): this;
  /** Add a search field bound to text state */
  searchable(text: Binding<string>, options?: SearchableOptions): this;
  /** Present content while a Boolean binding is true */
  sheet(isPresented: Binding<boolean>, content: () => View): this;
  /** Present content while a Boolean binding is true and handle dismissal */
  sheet(isPresented: Binding<boolean>, options: SheetOptions, content?: () => View): this;
  /** The document title while this view is shown (#40); a State or Binding keeps it in sync. */
  navigationTitle(title: string | State<string> | Binding<string>): this;
  /** Present content over the whole window while `isPresented` is true (#38). */
  fullScreenCover(isPresented: Binding<boolean>, content: () => View): this;
  fullScreenCover(isPresented: Binding<boolean>, options: SheetOptions, content?: () => View): this;
  /** An alert (`role="alertdialog"`). Escape runs the `cancel` action. */
  alert(title: string, isPresented: Binding<boolean>, options?: PresentationMessageOptions): this;
  /** A confirmation dialog. Escape and a backdrop click run the `cancel` action. */
  confirmationDialog(title: string, isPresented: Binding<boolean>, options?: PresentationMessageOptions & { titleVisibility?: 'automatic' | 'visible' | 'hidden' }): this;

  // Accessibility Modifiers
  accessibilityLabel(label: string | number | View | Signal<string | number>): this;
  accessibilityValue(value: string | number | View | Signal<string | number>): this;
  accessibilityHint(hint: string | number | View | Signal<string | number>): this;
  accessibilityIdentifier(identifier: string): this;

  // Gesture Modifiers (listeners are removed when the view is released)
  /**
   * Add a gesture recognizer.
   * @see https://developer.apple.com/documentation/swiftui/view/gesture(_:including:)
   */
  gesture(gesture: Gesture, options?: GestureOptions): this;
  /**
   * Recognize `gesture` together with this view's own gestures.
   * @see https://developer.apple.com/documentation/swiftui/view/simultaneousgesture(_:including:)
   */
  simultaneousGesture(gesture: Gesture, options?: GestureOptions): this;
  /**
   * `gesture` wins over this view's and its subviews' gestures of the same
   * kind (a tap over taps, a drag over drags).
   * @see https://developer.apple.com/documentation/swiftui/view/highprioritygesture(_:including:)
   */
  highPriorityGesture(gesture: Gesture, options?: GestureOptions): this;
  /** Handle a drag: `onChanged` while dragging, `onEnded` on release. */
  onDrag(onChanged?: (value: DragGestureValue) => void, onEnded?: (value: DragGestureValue) => void): this;
  /**
   * Run `action` after a long press.
   * @see https://developer.apple.com/documentation/swiftui/view/onlongpressgesture(minimumduration:maximumdistance:perform:onpressingchanged:)
   */
  onLongPressGesture(action: () => void, options?: LongPressGestureOptions): this;

  // Animation Modifiers
  /**
   * How the view appears when inserted inside `withAnimation`.
   * @see https://developer.apple.com/documentation/swiftui/view/transition(_:)
   */
  transition(transition: AnyTransition): this;
  /**
   * Animate this view's style changes (a CSS transition); `null` turns it off.
   * @see https://developer.apple.com/documentation/swiftui/view/animation(_:value:)
   */
  animation(animation?: Animation | null, value?: any): this;
  /**
   * Views with the same id in a namespace morph into each other in a View Transition.
   * @see https://developer.apple.com/documentation/swiftui/view/matchedgeometryeffect(id:in:properties:anchor:issource:)
   */
  matchedGeometryEffect(id: string, namespace: Namespace, options?: { isSource?: boolean }): this;

  // Shader Effect Modifiers (iOS 17+ in SwiftUI, SVG-filter-backed here)
  /**
   * Apply a per-pixel color shader (hueRotate, colorize, saturation, etc.).
   * @param shader From `ShaderLibrary.default.<colorize|brightness|hueRotate|...>`
   * @see https://developer.apple.com/documentation/swiftui/view/coloreffect(_:isenabled:)
   */
  colorEffect(shader: Shader, options?: ShaderModifierOptions): this;
  /**
   * Apply a per-pixel position warp shader (ripple, displace, etc.).
   * @see https://developer.apple.com/documentation/swiftui/view/distortioneffect(_:maxsampleoffset:isenabled:)
   */
  distortionEffect(shader: Shader, options?: ShaderModifierOptions & { maxSampleOffset?: { width: number; height: number } }): this;
  /**
   * Apply a full-layer sampling shader (blur, dropShadow, animatedGlow, etc.).
   * @see https://developer.apple.com/documentation/swiftui/view/layereffect(_:maxsampleoffset:isenabled:)
   */
  layerEffect(shader: Shader, options?: ShaderModifierOptions & { maxSampleOffset?: { width: number; height: number } }): this;

  // Environment
  /** Inject environment value */
  environment(keyPath: string, value: any): this;
  /** Inject environment object */
  environmentObject(object: ObservableObject): this;

  /** Render to DOM element */
  _render(): HTMLElement;
}

export interface ViewModifier {
  apply(element: HTMLElement): void;
}

export interface FrameOptions {
  width?: number | string;
  height?: number | string;
  minWidth?: number | string;
  /** `Infinity` (or `'infinity'`) fills the available width, like SwiftUI's `.infinity` */
  maxWidth?: number | string;
  minHeight?: number | string;
  /** `Infinity` (or `'infinity'`) fills the available height */
  maxHeight?: number | string;
  alignment?: Alignment;
}

export interface EdgeInsets {
  top?: number;
  leading?: number;
  bottom?: number;
  trailing?: number;
  horizontal?: number;
  vertical?: number;
}

export interface ShadowOptions {
  color?: Color | string;
  radius?: number;
  x?: number;
  y?: number;
}

export interface OnChangeOptions {
  initial?: boolean;
}

/** The action of `.task`. `signal` is aborted when the task is cancelled. */
export type TaskAction = (signal: AbortSignal) => void | Promise<void>;

export interface TaskOptions<T = unknown> {
  /** The value to observe. When it changes, the task is cancelled and restarted. */
  id: T | State<T> | Binding<T> | (() => T);
}

export type SearchFieldPlacementValue =
  | 'automatic'
  | 'navigationBarDrawer'
  | 'sidebar'
  | 'toolbar';

export const SearchFieldPlacement: {
  automatic: 'automatic';
  navigationBarDrawer: 'navigationBarDrawer';
  sidebar: 'sidebar';
  toolbar: 'toolbar';
};

export interface SearchableOptions {
  placement?: SearchFieldPlacementValue;
  prompt?: string;
  accessibilityLabel?: string;
  autocomplete?: string;
}

export interface SheetOptions {
  onDismiss?: () => void;
  content?: () => View;
}

// =============================================================================
// State Management
// =============================================================================

/** Reactive state container - triggers UI updates on change */
export class State<T> {
  constructor(initialValue: T);

  /** Current value - setting triggers re-render */
  value: T;

  /** @deprecated Use .value instead */
  wrappedValue: T;

  /** Get a Binding for two-way data flow */
  get binding(): Binding<T>;

  /** Subscribe to value changes */
  subscribe(callback: (newValue: T) => void): () => void;
}

/** Creates a new State instance */
export function createState<T>(initialValue: T): State<T>;

/** Two-way binding to a value */
export class Binding<T> {
  constructor(get: () => T, set: (value: T) => void);

  /** Current value */
  value: T;

  /** Current value (SwiftUI's name for `value`) */
  wrappedValue: T;

  /** Create a binding whose value is converted in both directions */
  transform<U>(transform: (value: T) => U, reverseTransform?: (value: U) => T): Binding<U>;

  /** Create a binding to a property of this binding's value */
  property<K extends keyof T>(keyPath: K): Binding<T[K]>;

  /** Create a binding to an element of this binding's array value */
  index(index: number): Binding<T extends readonly (infer E)[] ? E : unknown>;

  /** A binding with an immutable value */
  static constant<T>(value: T): Binding<T>;
}

/** Creates a new Binding instance */
export function createBinding<T>(get: () => T, set: (value: T) => void): Binding<T>;

/** Base class for observable view models */
export class ObservableObject {
  /** Declare a published property; writing it updates the views that read it */
  published<T>(name: string, initialValue: T): void;

  /** Get a Binding to a published property */
  binding<T = any>(propertyName: string): Binding<T>;

  /** Subscribe to any published property changes */
  subscribe(callback: () => void): () => void;

  /** Subscribe to changes of one published property */
  subscribeToProperty<T = any>(propertyName: string, callback: (newValue: T, oldValue: T) => void): () => void;

  /** Group several writes into one notification */
  batch(updateFn: () => void): void;

  /** Names of the published properties */
  get publishedPropertyNames(): string[];

  /** Copy the published properties into a plain object */
  snapshot(): Record<string, any>;

  /** Write the published properties back from a snapshot */
  restore(snapshot: Record<string, any>): void;
}

/** Mark a property as published (triggers updates on change) */
export function Published<T>(target: any, propertyKey: string): void;

/** Creates an observable object with automatic change tracking */
export function createObservable<T extends object>(target: T): T & ObservableObject;

/** iOS 17+ style Observable macro equivalent: makes an object's properties observable */
export function Observable<T extends object>(target: T): T;

/**
 * A value with a two-way binding projection, like SwiftUI's `@Bindable`.
 * Read or write `value`; pass `$binding` to a control that takes a binding.
 */
export function Bindable<T>(initialValue: T): {
  value: T;
  readonly $binding: { value: T; wrappedValue: T };
};

/** StateObject - owned observable that persists across re-renders */
export class StateObject<T extends ObservableObject> {
  constructor(wrappedValue: () => T);
  wrappedValue: T;
  projectedValue: T;
}

// =============================================================================
// Environment
// =============================================================================

/** Environment value keys */
export const EnvironmentValues: {
  colorScheme: string;
  layoutDirection: string;
  horizontalSizeClass: string;
  verticalSizeClass: string;
  locale: string;
  calendar: string;
  timeZone: string;
  dismiss: string;
  openURL: string;
  isEnabled: string;
  font: string;
  lineLimit: string;
  minimumScaleFactor: string;
  truncationMode: string;
};

/** Color scheme enum */
export const ColorScheme: {
  light: string;
  dark: string;
};

/** Layout direction enum */
export const LayoutDirection: {
  leftToRight: string;
  rightToLeft: string;
};

/** Size class enum */
export const UserInterfaceSizeClass: {
  compact: string;
  regular: string;
};

/** Device idiom enum */
export const UserInterfaceIdiom: {
  phone: string;
  pad: string;
  mac: string;
  tv: string;
  carPlay: string;
  vision: string;
};

/** Environment container for injecting values */
export class Environment {
  static set(key: string, value: any): void;
  static get(key: string): any;
  static subscribe(key: string, callback: (value: any) => void): () => void;
}

/** Environment object for sharing observable objects */
export class EnvironmentObject<T extends ObservableObject> {
  constructor(type: new () => T);
  wrappedValue: T;
}

// =============================================================================
// View Components
// =============================================================================

/** Display text content */
export function Text(content: string | number | Signal<string | number> | (() => string | number | null | undefined)): View & {
  /** Identify this view inside a Picker or TabView, like SwiftUI's `.tag(_:)` */
  tag(value: string | number): View;
  /** Set font style */
  font(font: Font): View;
  /** Set font weight */
  fontWeight(weight: FontWeight): View;
  /** Make text bold */
  bold(): View;
  /** Make text italic */
  italic(): View;
  /** Underline the text */
  underline(active?: boolean, color?: Color): View;
  /** Strikethrough the text */
  strikethrough(active?: boolean, color?: Color): View;
  /** Set line limit */
  lineLimit(limit: number | null): View;
  /** Set text alignment */
  multilineTextAlignment(alignment: TextAlignment): View;
  /** Set truncation mode */
  truncationMode(mode: TruncationMode): View;
  /** Set minimum scale factor */
  minimumScaleFactor(factor: number): View;
  /** Use monospaced digits */
  monospacedDigit(): View;
  /**
   * Marks this text as a heading at the given level. On the web this maps
   * the underlying tag to `<h1>`–`<h6>`, giving both screen-reader semantics
   * and SEO. `AccessibilityHeadingLevel.unspecified` (the default) keeps
   * the underlying `<span>`.
   *
   * @see https://developer.apple.com/documentation/swiftui/view/accessibilityheading(_:)
   *
   * @example
   * Text('Pricing')
   *   .accessibilityHeading(AccessibilityHeadingLevel.h1)
   *   .font(Font.largeTitle)
   */
  accessibilityHeading(level: AccessibilityHeadingLevelValue): View;
};

/**
 * Heading level for `Text(...).accessibilityHeading(_:)`. Mirrors
 * SwiftUI's `AccessibilityHeadingLevel`.
 */
export const AccessibilityHeadingLevel: {
  readonly h1: 'h1';
  readonly h2: 'h2';
  readonly h3: 'h3';
  readonly h4: 'h4';
  readonly h5: 'h5';
  readonly h6: 'h6';
  readonly unspecified: 'unspecified';
};

export type AccessibilityHeadingLevelValue = 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'unspecified';

/** Display an image */
export function Image(source: string | ImageResource | { systemName: string }): View & {
  /** Set image to be resizable */
  resizable(): View;
  /** Set aspect ratio */
  aspectRatio(contentMode?: ContentMode): View;
  /** Scale to fit */
  scaledToFit(): View;
  /** Scale to fill */
  scaledToFill(): View;
  /** Set rendering mode */
  renderingMode(mode: 'original' | 'template'): View;
  /** Set interpolation quality */
  interpolation(quality: 'none' | 'low' | 'medium' | 'high'): View;
  /** Alt text (a system symbol's aria-label) */
  accessibilityLabel(text: string): View;
  /** Called when the image loads */
  onLoad(handler: (event: Event) => void): View;
  /** Called when the image fails to load */
  onError(handler: (event: Event) => void): View;
};
export namespace Image {
  /** A system symbol (SF Symbols name), drawn with a Unicode character */
  function systemName(name: string): ReturnType<typeof Image>;
}

/** An image's size in points and its files, made by `ImageResource(...)` */
export interface ImageResource {
  readonly width: number;
  readonly height: number;
  readonly files: ReadonlyArray<{ readonly scale: number; readonly url: string }>;
}
/**
 * An image as an asset catalog holds it: its size in points (the 1x file's
 * pixel size) and its files by scale. The browser reserves the size before a
 * file loads, and downloads the file that fits the screen and the displayed
 * width.
 */
export function ImageResource(options: {
  width: number;
  height: number;
  scales: { [scale: number]: string | URL };
}): ImageResource;

/** Content mode for images */
export const ContentMode: {
  fit: string;
  fill: string;
};
/** A value of `ContentMode` */
export type ContentMode = (typeof ContentMode)[keyof typeof ContentMode];

/** Label with icon and text */
export function Label(title: string, options: { systemImage?: string; image?: string }): View & {
  labelStyle(style: LabelStyle): View;
};
export function Label(options: { title: () => View; icon?: () => View }): View & {
  labelStyle(style: LabelStyle): View;
};

// =============================================================================
// Controls
// =============================================================================

/** A button with a role, SwiftUI's `Button(_:role:action:)` (#38). */
export function Button(label: string, options: { role?: 'cancel' | 'destructive' }, action: () => void): View & {
  buttonStyle(style: ButtonStyle): View;
  disabled(isDisabled: boolean): View;
};
/** Interactive button */
export function Button(label: string | View, action: () => void): View & {
  /** Set button style */
  buttonStyle(style: ButtonStyle): View;
  /** Disable the button */
  disabled(isDisabled: boolean): View;
};

/** Button style names, passed as strings: `.buttonStyle('borderedProminent')` */
export type ButtonStyle = 'automatic' | 'bordered' | 'borderedProminent' | 'borderless' | 'plain';

/** Text input field */
export function TextField(placeholder: string, text: Binding<string>): View & {
  /** Set text field style */
  textFieldStyle(style: 'default' | 'roundedBorder' | 'plain'): View;
  /** Disable autocorrect */
  disableAutocorrection(disable: boolean): View;
  /** Set keyboard type */
  keyboardType(type: string): View;
  /** Handle submit */
  onSubmit(action: () => void): View;
};

/** Secure password input */
export function SecureField(placeholder: string, text: Binding<string>): View;

/** Boolean toggle switch */
export function Toggle(label: string | View, isOn: Binding<boolean>): View & {
  /** Set toggle style */
  toggleStyle(style: ToggleStyle): View;
  /** Set tint color */
  tint(color: Color): View;
};

/** Toggle style names, passed as strings: `.toggleStyle('switch')` */
export type ToggleStyle = 'automatic' | 'switch' | 'button' | 'checkbox';

/** Slider for selecting a value from a range */
export function Slider(
  value: Binding<number>,
  options?: { in?: [number, number]; step?: number }
): View & {
  /** Set tint color */
  tint(color: Color): View;
};

/** Stepper for incrementing/decrementing values */
export function Stepper(
  label: string | View,
  value: Binding<number>,
  options?: { in?: [number, number]; step?: number }
): View;

/** Picker for selecting from options */
export function Picker<T>(
  label: string,
  selection: Binding<T>,
  content: () => View
): View & {
  /** Set picker style */
  pickerStyle(style: PickerStyle): View;
};

/** Picker style presets */
export const PickerStyle: {
  automatic: string;
  menu: string;
  segmented: string;
  wheel: string;
  inline: string;
};
/** A value of `PickerStyle` */
export type PickerStyle = (typeof PickerStyle)[keyof typeof PickerStyle];

/** Date picker */
export function DatePicker(
  label: string,
  selection: Binding<Date>,
  options?: { displayedComponents?: DatePickerComponents }
): View;

/** Date picker components */
export const DatePickerComponents: {
  date: string;
  hourAndMinute: string;
};
/** A value of `DatePickerComponents` */
export type DatePickerComponents = (typeof DatePickerComponents)[keyof typeof DatePickerComponents];

/** Color picker */
export function ColorPicker(label: string, selection: Binding<Color>): View;

/** Dropdown menu */
export function Menu(label: string | { label: () => View }, ...items: View[]): View & {
  /** A tap runs the action; a secondary click (or long press) opens the menu */
  primaryAction(action: () => void): View;
};

// =============================================================================
// Layout
// =============================================================================

interface StackOptions {
  alignment?: Alignment | HorizontalAlignment | VerticalAlignment;
  spacing?: number;
}

/** Vertical stack - arranges children top to bottom */
export function VStack(options: StackOptions, ...children: View[]): View;
export function VStack(...children: View[]): View;

/** Horizontal stack - arranges children leading to trailing */
export function HStack(options: StackOptions, ...children: View[]): View;
export function HStack(...children: View[]): View;

/** Z-axis stack - layers children on top of each other */
export function ZStack(options: { alignment?: Alignment }, ...children: View[]): View;
export function ZStack(...children: View[]): View;

/** Lazy vertical stack - only renders visible items */
export function LazyVStack(options: StackOptions, ...children: View[]): View;

/** Lazy horizontal stack - only renders visible items */
export function LazyHStack(options: StackOptions, ...children: View[]): View;

/** Flexible space that expands to fill available space */
export function Spacer(options?: { minLength?: number }): View;

/** Visual separator line */
export function Divider(): View;

/** CSS Grid layout */
export function Grid(options: { alignment?: Alignment; horizontalSpacing?: number; verticalSpacing?: number }, ...children: View[]): View;

/** Grid row container */
export function GridRow(options: { alignment?: VerticalAlignment }, ...children: View[]): View;

/** Grid item configuration */
export function GridItem(options?: { size?: GridItemSize; spacing?: number; alignment?: Alignment }): any;

/** Grid item size */
export const GridItemSize: {
  fixed(value: number): any;
  flexible(minimum?: number, maximum?: number): any;
  adaptive(minimum: number, maximum?: number): any;
};
/** A value of `GridItemSize` */
export type GridItemSize = (typeof GridItemSize)[keyof typeof GridItemSize];

/** Lazy vertical grid */
export function LazyVGrid(columns: any[], options?: { spacing?: number; pinnedViews?: any }, ...children: View[]): View;

/** Lazy horizontal grid */
export function LazyHGrid(rows: any[], options?: { spacing?: number; pinnedViews?: any }, ...children: View[]): View;

/** Access parent geometry */
export function GeometryReader(content: (geometry: GeometryProxy) => View): View;

/** Geometry information, passed to a `GeometryReader` content closure */
export class GeometryProxy {
  private constructor();
  readonly size: { width: number; height: number };
  readonly safeAreaInsets: EdgeInsets;
  frame(coordinateSpace?: string): { x: number; y: number; width: number; height: number };
}

/** Chooses first child that fits */
export function ViewThatFits(options?: { in?: 'horizontal' | 'vertical' }, ...children: View[]): View;

/** Alignment options */
export const Alignment: {
  center: string;
  leading: string;
  trailing: string;
  top: string;
  bottom: string;
  topLeading: string;
  topTrailing: string;
  bottomLeading: string;
  bottomTrailing: string;
};
/** A value of `Alignment` */
export type Alignment = (typeof Alignment)[keyof typeof Alignment];

export const HorizontalAlignment: {
  leading: string;
  center: string;
  trailing: string;
};
/** A value of `HorizontalAlignment` */
export type HorizontalAlignment = (typeof HorizontalAlignment)[keyof typeof HorizontalAlignment];

export const VerticalAlignment: {
  top: string;
  center: string;
  bottom: string;
  firstTextBaseline: string;
  lastTextBaseline: string;
};
/** A value of `VerticalAlignment` */
export type VerticalAlignment = (typeof VerticalAlignment)[keyof typeof VerticalAlignment];

// =============================================================================
// Lists & Collections
// =============================================================================

/** Scrollable list of items */
export function List<T>(data: T[], options: ListOptions & { id?: string }, rowContent: (item: T) => View): View & {
  /** Set list style */
  listStyle(style: ListStyle): View;
};
export function List(options: ListOptions | View, ...children: View[]): View & {
  /** Set list style */
  listStyle(style: ListStyle): View;
};

export interface ListOptions {
  /** Selected row id, or a Set of ids for multiple selection. Rows are ids from the data, or `.tag(_:)` values of children. */
  selection?: Binding<any>;
}

/** List style presets */
export const ListStyle: {
  automatic: string;
  plain: string;
  inset: string;
  grouped: string;
  insetGrouped: string;
  sidebar: string;
};
/** A value of `ListStyle` */
export type ListStyle = (typeof ListStyle)[keyof typeof ListStyle];

/** Iterate over a collection */
export function ForEach<T>(
  data: T[],
  content: (item: T, index: number) => View
): View;
export function ForEach<T>(
  data: T[],
  options: { id: keyof T | ((item: T) => any) },
  content: (item: T, index: number) => View
): View;

/** Create a range of numbers */
export function Range(start: number, end: number): number[];

// =============================================================================
// Reactive control flow and helpers
// =============================================================================

/**
 * Conditional content. Renders `thenView` while `when()` is truthy and
 * `elseView` (or nothing) otherwise; the stand-in for `if`/`else` in a
 * SwiftUI view body.
 */
export function Show(when: () => unknown, thenView: View, elseView?: View): View;

/**
 * Reactive keyed list. Renders `render(item, index)` for each element of
 * `each()` and keeps a row's DOM while its key stays in the array. The key
 * defaults to the item's `id`, else its index.
 */
export function For<T>(
  each: () => readonly T[],
  render: (item: T, index: number) => View,
  keyFn?: (item: T, index: number) => unknown
): View;

/**
 * Run `fn` now and again whenever state it read changes. Returns a function
 * that stops it; it also stops when the view that created it goes away.
 */
export function effect(fn: () => void): () => void;

/** Read state inside `fn` without subscribing the surrounding effect to it */
export function untrack<T>(fn: () => T): T;

/** Group several state writes into one update */
export function batch<T>(fn: () => T): T;

/** Apply pending state updates now, instead of waiting for the next microtask */
export function flushSync(): void;

/** Group items with header/footer */
export function Section(
  options: { header?: View | string; footer?: View | string },
  ...children: View[]
): View;

// =============================================================================
// Containers
// =============================================================================

/** Scrollable container */
export interface ScrollViewMethods {
  /** Snap to full pages */
  pagingEnabled(): View & ScrollViewMethods;
  /** Snap children to an edge or the center */
  scrollTargetLayout(alignment?: 'start' | 'center' | 'end'): View & ScrollViewMethods;
  /** Called with the scroll offset */
  onScroll(handler: (position: { x: number; y: number; target: HTMLElement }) => void): View & ScrollViewMethods;
}
export function ScrollView(
  options: {
    axis?: 'vertical' | 'horizontal' | 'both';
    showsIndicators?: boolean;
    bounces?: boolean;
    onScroll?: (position: { x: number; y: number; target: HTMLElement }) => void;
  },
  ...children: Array<View | (() => View)>
): View & ScrollViewMethods;
export function ScrollView(...children: Array<View | (() => View)>): View & ScrollViewMethods;

/** Logical grouping (no visual effect) */
export function Group(...children: View[]): View;

/** Form container for settings/input */
export function Form(...children: View[]): View & {
  /** Set form style */
  formStyle(style: FormStyle): View;
};

/** Form style presets */
export const FormStyle: {
  automatic: string;
  grouped: string;
  columns: string;
};
/** A value of `FormStyle` */
export type FormStyle = (typeof FormStyle)[keyof typeof FormStyle];

/** Expandable/collapsible section */
export function DisclosureGroup(
  label: string | View,
  options?: { isExpanded?: Binding<boolean> },
  ...children: View[]
): View;

// =============================================================================
// Navigation
// =============================================================================

/** Navigation container with push/pop stack */
export function NavigationStack(
  root: View | (() => View),
  options?: {
    /** How pushed views animate in. Default: 'slide'. */
    transitionStyle?: 'slide' | 'fade' | 'none';
    /** Transition duration in milliseconds. Default: 300. */
    transitionDuration?: number;
    /** Values shown above the root, built by `navigationDestination` */
    path?: NavigationPath;
  }
): View & {
  /** Push a view onto the stack */
  push(view: View | (() => View), title?: string, animated?: boolean): void;
  /** Pop the top view */
  pop(animated?: boolean): void;
  /** Pop back to the root view */
  popToRoot(animated?: boolean): void;
  /** Number of pushed views */
  readonly depth: number;
  /** Whether there is a view to pop */
  readonly canGoBack: boolean;
  /** Define the view shown for a value of the given type on the navigation path */
  navigationDestination<T>(forType: (new (...args: any[]) => T) | string, destination: (value: T) => View): View;
};

/** Trigger navigation to a destination inside the enclosing NavigationStack */
export function NavigationLink(
  label: string | View,
  destination: View | (() => View),
  options?: {
    /** Title shown for the destination */
    title?: string;
    /** URL of the destination; the link renders as `<a href>` instead of `<button>` */
    url?: string;
  }
): View;

/** An alert or confirmation-dialog action. A `Button` made with `{ role }` works too. */
export interface PresentationAction {
  title: string;
  role?: 'cancel' | 'destructive';
  action?: () => void;
}

export interface PresentationMessageOptions {
  /** Actions, or a function returning them. Default: one "OK" cancel action. */
  actions?: Array<PresentationAction | View> | (() => Array<PresentationAction | View>);
  /** Message text or view. */
  message?: string | View | (() => string | View);
  onDismiss?: () => void;
}

/** Button that pops the enclosing NavigationStack */
export function BackButton(label?: string): View;

/** Navigation path for programmatic navigation */
/** A destination registered for a data type, used by `navigationDestination` */
export class NavigationDestination<T = any> {
  constructor(dataType: string | (new (...args: any[]) => T), destination: (value: T) => View);
  matches(value: unknown): boolean;
  build(value: T): View;
}

/** A JSON-serializable form of a `NavigationPath` */
export class CodableRepresentation {
  constructor(navigationPath: NavigationPath);
  readonly path: any[];
  toJSON(): string;
  static fromJSON(json: string): CodableRepresentation;
}

export class NavigationPath {
  constructor(path?: any[]);

  /** JSON-serializable form of this path, for persistence */
  readonly codable: CodableRepresentation;

  /** Number of items in path */
  count: number;

  /** Whether path is empty */
  isEmpty: boolean;

  /** Push a value onto the path */
  append(value: any): void;

  /** Pop the last value */
  removeLast(k?: number): void;

  /** Clear the path */
  clear(): void;
}

/** Multi-column navigation (iPad/Mac style) */
export function NavigationSplitView(options: {
  /** Receives `navigate(view)` (show a view in the detail column) and `setSelectedItem(item)` */
  sidebar: (context: { navigate(view: View): void; setSelectedItem(item: any): void; selectedItem: any }) => View;
  /** Middle column, shown at 1200px and wider */
  content?: () => View;
  detail: () => View;
  columnVisibility?: NavigationSplitViewVisibility;
  sidebarWidth?: { min?: number; ideal?: number; max?: number };
  contentWidth?: { min?: number; ideal?: number; max?: number };
}): View;

/** Split view visibility options */
export const NavigationSplitViewVisibility: {
  automatic: string;
  all: string;
  doubleColumn: string;
  detailOnly: string;
};
/** A value of `NavigationSplitViewVisibility` */
export type NavigationSplitViewVisibility = (typeof NavigationSplitViewVisibility)[keyof typeof NavigationSplitViewVisibility];

/** Tab bar navigation */
export function TabView(
  selection: Binding<any> | State<any>,
  ...tabs: View[]
): View & {
  /** Set tab view style; `{ indexDisplayMode: 'never' }` hides the page dots */
  tabViewStyle(style: TabViewStyle, options?: { indexDisplayMode?: 'automatic' | 'never' }): View;
};
export function TabView(...tabs: View[]): View & {
  tabViewStyle(style: TabViewStyle, options?: { indexDisplayMode?: 'automatic' | 'never' }): View;
};

/** Tab view style presets */
export const TabViewStyle: {
  automatic: string;
  page: string;
  pageAlwaysVisible: string;
};
/** A value of `TabViewStyle` */
export type TabViewStyle = (typeof TabViewStyle)[keyof typeof TabViewStyle];

// =============================================================================
// Shapes
// =============================================================================

/** Base shape interface */
export interface Shape extends View {
  /** Fill the shape with a color */
  fill(color: Color | string): View;
  /** Stroke the shape outline */
  stroke(color: Color | string, lineWidth?: number): View;
  /** Stroke with style options */
  strokeBorder(color: Color | string, lineWidth?: number): View;
}

/** Rectangle shape */
export function Rectangle(): Shape;

/** Rounded rectangle shape */
export function RoundedRectangle(options: { cornerRadius: number } | { cornerSize: { width: number; height: number } }): Shape;

/** Rectangle with a different radius on each corner */
export function UnevenRoundedRectangle(options?: {
  topLeading?: number;
  topTrailing?: number;
  bottomLeading?: number;
  bottomTrailing?: number;
}): Shape;

/** Circle shape */
export function Circle(): Shape;

/** Ellipse/oval shape */
export function Ellipse(): Shape;

/** Capsule/pill shape */
export function Capsule(): Shape;

/** Custom path shape */
export function Path(builder: (path: PathBuilder) => void): Shape;

/** Path builder interface */
export interface PathBuilder {
  move(to: { x: number; y: number }): void;
  addLine(to: { x: number; y: number }): void;
  addQuadCurve(to: { x: number; y: number }, control: { x: number; y: number }): void;
  addCurve(to: { x: number; y: number }, control1: { x: number; y: number }, control2: { x: number; y: number }): void;
  addArc(center: { x: number; y: number }, radius: number, startAngle: number, endAngle: number, clockwise?: boolean): void;
  addRect(rect: { x: number; y: number; width: number; height: number }): void;
  addRoundedRect(rect: { x: number; y: number; width: number; height: number }, cornerSize: { width: number; height: number }): void;
  addEllipse(in_: { x: number; y: number; width: number; height: number }): void;
  closeSubpath(): void;
}

// =============================================================================
// Graphics
// =============================================================================

/** Color type with system colors and custom initialization */
export class Color {
  /** Create color from hex string */
  static hex(hex: string): Color;
  /** Create color from RGB values (0-255) */
  static rgb(r: number, g: number, b: number, a?: number): Color;
  /** Create color from HSB values */
  static hsb(h: number, s: number, b: number, a?: number): Color;

  /** Adjust opacity */
  opacity(value: number): Color;

  // System Colors
  static readonly blue: Color;
  static readonly red: Color;
  static readonly green: Color;
  static readonly orange: Color;
  static readonly yellow: Color;
  static readonly pink: Color;
  static readonly purple: Color;
  static readonly teal: Color;
  static readonly cyan: Color;
  static readonly indigo: Color;
  static readonly mint: Color;
  static readonly brown: Color;
  static readonly gray: Color;
  static readonly black: Color;
  static readonly white: Color;
  static readonly clear: Color;

  // Semantic Colors
  static readonly primary: Color;
  static readonly secondary: Color;
  static readonly accentColor: Color;

  // Background Colors
  static readonly systemBackground: Color;
  static readonly secondarySystemBackground: Color;
  static readonly tertiarySystemBackground: Color;

  // Label Colors
  static readonly label: Color;
  static readonly secondaryLabel: Color;
  static readonly tertiaryLabel: Color;
  static readonly quaternaryLabel: Color;
}

/** Font type with system fonts and custom initialization */
export class Font {
  /** Create system font with size and weight */
  static system(size: number, weight?: FontWeight, design?: FontDesign): Font;
  /** Create custom font */
  static custom(name: string, size: number): Font;

  // Preset Fonts
  static readonly largeTitle: Font;
  static readonly title: Font;
  static readonly title2: Font;
  static readonly title3: Font;
  static readonly headline: Font;
  static readonly subheadline: Font;
  static readonly body: Font;
  static readonly callout: Font;
  static readonly footnote: Font;
  static readonly caption: Font;
  static readonly caption2: Font;

  /** Apply weight to font */
  weight(weight: FontWeight): Font;
  /** Apply italic style */
  italic(): Font;
  /** Apply bold weight */
  bold(): Font;
  /** Use monospaced design */
  monospaced(): Font;
}

/** Font weight options */
export type FontWeight =
  | 'ultraLight' | 'thin' | 'light' | 'regular'
  | 'medium' | 'semibold' | 'bold' | 'heavy' | 'black';

/** Font design options */
export type FontDesign = 'default' | 'rounded' | 'serif' | 'monospaced';

/** Text alignment options */
export type TextAlignment = 'leading' | 'center' | 'trailing';

/** Text truncation mode */
export type TruncationMode = 'head' | 'middle' | 'tail';

/** Linear gradient */
export function LinearGradient(options: {
  colors: Color[];
  startPoint?: UnitPoint;
  endPoint?: UnitPoint;
}): View;

/** Radial gradient */
export function RadialGradient(options: {
  colors: Color[];
  center?: UnitPoint;
  startRadius?: number;
  endRadius?: number;
}): View;

/** Angular/conic gradient */
export function AngularGradient(options: {
  colors: Color[];
  center?: UnitPoint;
  startAngle?: number;
  endAngle?: number;
}): View;

/** Unit point for gradient positions */
export const UnitPoint: {
  zero: { x: number; y: number };
  center: { x: number; y: number };
  leading: { x: number; y: number };
  trailing: { x: number; y: number };
  top: { x: number; y: number };
  bottom: { x: number; y: number };
  topLeading: { x: number; y: number };
  topTrailing: { x: number; y: number };
  bottomLeading: { x: number; y: number };
  bottomTrailing: { x: number; y: number };
};
/** A value of `UnitPoint` */
export type UnitPoint = (typeof UnitPoint)[keyof typeof UnitPoint];

// =============================================================================
// Shader Effects (SwiftUI iOS 17+ shader modifiers, SVG-filter-backed)
// =============================================================================

/** The three shader kinds — mirrors the modifier each Shader is valid for. */
export const ShaderKind: {
  readonly color: 'color';
  readonly distortion: 'distortion';
  readonly layer: 'layer';
};

export type ShaderKindValue = 'color' | 'distortion' | 'layer';

/**
 * A compiled shader effect. Constructed via `ShaderLibrary.default.<name>(args)`.
 * Pass to `.colorEffect()` / `.distortionEffect()` / `.layerEffect()` on any View.
 *
 * @see https://developer.apple.com/documentation/swiftui/shader
 */
export class Shader {
  readonly kind: ShaderKindValue;
  readonly name: string;
  readonly id: string;
}

export interface ShaderModifierOptions {
  isEnabled?: boolean;
}

/**
 * `ShaderLibrary.default` is the curated catalogue of preset shaders.
 * Each factory returns a `Shader` instance ready for a `.xxxEffect()` modifier.
 *
 * @example
 *   Image('cat.jpg')
 *     .colorEffect(ShaderLibrary.default.hueRotate(90))
 *     .layerEffect(ShaderLibrary.default.blur(4));
 *
 * @see https://developer.apple.com/documentation/swiftui/shaderlibrary
 */
export const ShaderLibrary: {
  default: {
    // ── Color effects ──
    /** Multiply RGB by a target color. */
    colorize(color: Color | string | [number, number, number, number?]): Shader;
    /** amount: 0 = black, 1 = unchanged, >1 = brighter. */
    brightness(amount: number): Shader;
    /** amount: 0 = grey, 1 = unchanged, >1 = punchier. */
    contrast(amount: number): Shader;
    /** amount: 0 = greyscale, 1 = unchanged. */
    saturation(amount: number): Shader;
    /** Rotate hue by N degrees. */
    hueRotate(angleDegrees: number): Shader;
    /** amount: 0 = unchanged, 1 = fully greyscale. */
    grayscale(amount?: number): Shader;
    /** amount: 0 = unchanged, 1 = fully inverted. */
    invert(amount?: number): Shader;
    /** amount: 0 = unchanged, 1 = full sepia tone. */
    sepia(amount?: number): Shader;

    // ── Layer effects ──
    /** Gaussian blur. radius in pixels. */
    blur(radius: number): Shader;
    /** SwiftUI-style drop shadow. */
    dropShadow(opts: { color?: Color | string; radius?: number; x?: number; y?: number }): Shader;

    // ── Distortion effects ──
    /** Turbulence-displaced ripple. */
    ripple(opts: { amplitude?: number; frequency?: number; seed?: number }): Shader;

    // ── Animated effects (embed SVG <animate>, GPU-driven, no rAF) ──
    /** Continuously cycles the hue around the full 360° wheel. */
    animatedHueRotate(opts: { duration?: number }): Shader;
    /** Heat-shimmer / breathing ripple. */
    animatedRipple(opts: { amplitude?: number; frequency?: number; duration?: number; seed?: number }): Shader;
    /** Pulsing neon glow — drop shadow whose radius breathes in/out. */
    animatedGlow(opts: { color?: Color | string; baseRadius?: number; peakRadius?: number; duration?: number }): Shader;
  };
};

// =============================================================================
// Animation
// =============================================================================

/** Animate changes within the block */
export function withAnimation(animation?: Animation, body?: () => void): Promise<void>;
export function withAnimation(body: () => void): Promise<void>;
export function animate(animation?: Animation, body?: () => void, completion?: () => void): Promise<void>;
export function animate(body: () => void, completion?: () => void): Promise<void>;
export function animateStyles(
  element: HTMLElement,
  styles: Partial<CSSStyleDeclaration>,
  options?: { properties?: string[] | string; completion?: () => void }
): Promise<void>;
export function animateStyles(
  element: HTMLElement,
  animation: Animation,
  styles: Partial<CSSStyleDeclaration>,
  options?: { properties?: string[] | string; completion?: () => void }
): Promise<void>;

/** Animation configuration */
export class Animation {
  /** Default animation */
  static readonly default: Animation;

  /** Linear animation */
  static linear(duration?: number): Animation;

  /** Ease in animation */
  static easeIn(duration?: number): Animation;

  /** Ease out animation */
  static easeOut(duration?: number): Animation;

  /** Ease in and out animation */
  static easeInOut(duration?: number): Animation;

  /** Spring animation */
  static spring(options?: {
    response?: number;
    dampingFraction?: number;
    blendDuration?: number;
  }): Animation;

  /** Bouncy spring */
  static bouncy(duration?: number, extraBounce?: number): Animation;

  /** Smooth spring */
  static smooth(duration?: number): Animation;

  /** Snappy spring */
  static snappy(duration?: number): Animation;

  /** Interactive spring */
  static interactiveSpring(response?: number, dampingFraction?: number): Animation;

  /** Set animation delay */
  delay(delay: number): Animation;

  /** Set animation speed */
  speed(speed: number): Animation;

  /** Repeat animation */
  repeatCount(count: number, autoreverses?: boolean): Animation;

  /** Repeat forever */
  repeatForever(autoreverses?: boolean): Animation;
}

/** Transition for view insertion/removal */
export class AnyTransition {
  /** Fade transition */
  static readonly opacity: AnyTransition;

  /** Scale transition */
  static scale(scale?: number, anchor?: UnitPoint): AnyTransition;

  /** Slide transition */
  static readonly slide: AnyTransition;

  /** Move from edge */
  static move(edge: 'top' | 'bottom' | 'leading' | 'trailing'): AnyTransition;

  /** Asymmetric insertion/removal */
  static asymmetric(insertion: AnyTransition, removal: AnyTransition): AnyTransition;

  /** Combine transitions */
  combined(with_: AnyTransition): AnyTransition;

  /** Set animation for transition */
  animation(animation: Animation): AnyTransition;
}

/** Namespace for matched geometry effect */
export class Namespace {
  constructor();
  readonly id: string;
  /** The view-transition-name for `viewId` in this namespace. */
  name(viewId: string): string;
}

// =============================================================================
// Gestures
// =============================================================================

/** Base gesture interface */
export interface Gesture {
  onChanged(action: (value: any) => void): Gesture;
  onEnded(action: (value: any) => void): Gesture;
}

/**
 * Which gestures `.gesture(_:including:)` enables.
 * @see https://developer.apple.com/documentation/swiftui/gesturemask
 */
export type GestureMaskValue = 'all' | 'gesture' | 'subviews' | 'none';
export const GestureMask: {
  readonly all: 'all';
  readonly gesture: 'gesture';
  readonly subviews: 'subviews';
  readonly none: 'none';
};

/** Options of `.gesture`, `.simultaneousGesture` and `.highPriorityGesture`. */
export interface GestureOptions {
  /** Default `GestureMask.all`. */
  including?: GestureMaskValue;
}

/** Tap gesture */
export function TapGesture(count?: number): Gesture;

/** Long press options; `minimumDuration` is in seconds. */
export interface LongPressGestureOptions {
  minimumDuration?: number;
  maximumDistance?: number;
}

/** Long press gesture */
export function LongPressGesture(options?: LongPressGestureOptions): Gesture & {
  onEnded(action: (value: { location: { x: number; y: number } }) => void): Gesture;
};

/** Drag gesture */
export function DragGesture(options?: { minimumDistance?: number }): Gesture & {
  onChanged(action: (value: DragGestureValue) => void): Gesture;
  onEnded(action: (value: DragGestureValue) => void): Gesture;
};

/** Drag gesture value */
export interface DragGestureValue {
  translation: { width: number; height: number };
  location: { x: number; y: number };
  startLocation: { x: number; y: number };
  velocity: { width: number; height: number };
  time: number;
}

/** Magnification (pinch) gesture */
export function MagnificationGesture(options?: { minimumScaleDelta?: number }): Gesture & {
  onChanged(action: (value: { magnification: number; velocity: number }) => void): Gesture;
  onEnded(action: (value: { magnification: number; velocity: number }) => void): Gesture;
};

/** Rotation gesture */
export function RotationGesture(options?: { minimumAngleDelta?: number }): Gesture & {
  onChanged(action: (value: { rotation: number; velocity: number }) => void): Gesture;
  onEnded(action: (value: { rotation: number; velocity: number }) => void): Gesture;
};

// =============================================================================
// App Lifecycle
// =============================================================================

/** Create and mount an app */
export function App(content: () => View): {
  /**
   * Mount to a DOM element. `mode: 'replace'` keeps the host's static
   * fallback until the view is ready, swaps them in one step and holds the
   * host's size meanwhile (no layout shift). `mode: 'adopt'` hydrates
   * markup from renderDocument or renderToString: the view renders onto the
   * server's DOM nodes, keeping their identity, focus and scroll offsets,
   * creates fresh nodes only where the markup differs, and warns in
   * development at the first difference. A host filled by
   * `build.js --prerender` is adopted without a mode.
   */
  mount(selector: string | HTMLElement, options?: { mode?: 'replace' | 'adopt' }): AppInstance;
  /** Refresh the UI */
  refresh(): void;
};

/** Window group scene container */
export function WindowGroup(
  title?: string,
  content?: () => View
): View;

/** Window resizability options */
export const WindowResizability: {
  automatic: string;
  contentSize: string;
  contentMinSize: string;
};

/** Scene protocol */
export class Scene {}

/** Settings scene (macOS) */
export function Settings(content: () => View): View;

/** Document-based app scene */
export function DocumentGroup(
  options: { newDocument: () => any; editor: (document: any) => View }
): View;

// =============================================================================
// View Builder Helpers
// =============================================================================

/** Empty view (renders nothing) */
export function EmptyView(): View;

/** Wrap any view */
export function AnyView(view: View): View;

/** Empty view (renders nothing); same as `EmptyView()` */
export function Empty(): View;

/** Type-erased view; same as `AnyView(view)` */
export function Any(view: View): View;

/** Shows one of two views, chosen when it renders; each may be a function returning it */
export function ConditionalContent(
  condition: boolean | (() => boolean),
  trueContent: View | null | (() => View | null),
  falseContent?: View | null | (() => View | null)
): View;

/** Result-builder helpers, mirroring SwiftUI's `@ViewBuilder` */
export class ViewBuilder {
  static buildBlock(...components: (View | View[] | null | undefined)[]): View;
  static buildIf(condition: boolean, builder: () => View): View;
  static buildEither(condition: boolean, trueBuilder: () => View, falseBuilder: () => View): View;
  static buildArray<T>(array: T[], builder: (item: T, index: number) => View): View[];
  static buildLimitedAvailability(builder: () => View): View;
}

/** Build view from function or views */
export function buildView(...views: (View | View[] | null | undefined)[]): View;

/** Logical grouping */
export function Group(...children: View[]): View;

/** Library version */
export const VERSION: string;

// =============================================================================
// Further constants and helpers
// =============================================================================

/** Scroll and fitting axes */
export const Axis: {
  horizontal: 'horizontal';
  vertical: 'vertical';
  both: 'both';
};

/** The axes ViewThatFits measures (same values as `Axis`) */
export const ViewThatFitsAxis: typeof Axis;

/** Label styles */
export const LabelStyle: {
  automatic: 'automatic';
  titleOnly: 'titleOnly';
  iconOnly: 'iconOnly';
  titleAndIcon: 'titleAndIcon';
};

/** DatePicker styles */
export const DatePickerStyle: {
  automatic: 'automatic';
  compact: 'compact';
  graphical: 'graphical';
  wheel: 'wheel';
};

/** Views a lazy stack pins while scrolling */
export const PinnedScrollableViews: {
  sectionHeaders: 'sectionHeaders';
  sectionFooters: 'sectionFooters';
};

/** Window styles */
export const WindowStyle: {
  automatic: 'automatic';
  hiddenTitleBar: 'hiddenTitleBar';
  plain: 'plain';
  titleBar: 'titleBar';
};

/** Linear gradient directions */
export const GradientDirection: {
  toTop: string;
  toBottom: string;
  toLeft: string;
  toRight: string;
  toTopLeft: string;
  toTopRight: string;
  toBottomLeft: string;
  toBottomRight: string;
};

/** Create a StateObject from a function that makes the ObservableObject */
export function createStateObject<T extends ObservableObject>(initializer: () => T): StateObject<T>;

/** Create a StateObject from an ObservableObject class and its constructor arguments */
export function stateObject<T extends ObservableObject, A extends any[]>(
  ObjectClass: new (...args: A) => T,
  ...args: A
): StateObject<T>;

/** Whether a `withAnimation` body is running */
export function isAnimating(): boolean;

/** The animation of the running `withAnimation` body, if any */
export function currentAnimation(): Animation | null;

/** Whether the browser supports the View Transitions API */
export function isViewTransitionSupported(): boolean;

/** Whether the user asked the system to reduce motion */
export function prefersReducedMotion(): boolean;

/** The idiom of the current device, one of `UserInterfaceIdiom` */
export function currentDeviceIdiom(): string;

// =============================================================================
// Default Export
// =============================================================================

import * as SwiftUICore from './core.js';

/**
 * The default export: every declared named export of this module as one
 * namespace object (the runtime default carries the same values).
 */
declare const SwiftUI: Omit<typeof SwiftUICore, 'default'>;

export default SwiftUI;

// ---------------------------------------------------------------------------
// Classes and functions behind the public API (#47). They are exported for
// advanced use and tests; prefer the factory functions. Every built-in view
// is a descriptor (#48); `View` remains only as the deprecated base of
// user-defined class views.
// ---------------------------------------------------------------------------

/** A mounted app, returned by `App(...).mount(...)`. */
export class AppInstance {
  mount(selector: string | HTMLElement, options?: { mode?: 'replace' | 'adopt' }): AppInstance;
  unmount(): AppInstance;
}

/** The value behind a `Color` (RGBA components). */
export class ColorValue {
  constructor(red: number, green: number, blue: number, alpha?: number);
  rgba(): string;
}

/** The value behind a `Font`. */
export class FontValue {}

/** Base class of the gesture recognizers. */
export class GestureBase {}
export class DragGestureRecognizer extends GestureBase {}
export class LongPressGestureRecognizer extends GestureBase {}
export class MagnificationGestureRecognizer extends GestureBase {}
export class RotationGestureRecognizer extends GestureBase {}
export class TapGestureRecognizer extends GestureBase {}

/** Observation tracking state used by `withObservationTracking`. */
export class ObservationTracking {}
/** Run `apply`, calling `onChange` once when an observed value it read changes. */
export function withObservationTracking<T>(apply: () => T, onChange: () => void): T;
/** Run `fn` with `context` recording the observable reads it makes. */
export function withTracking<T>(context: object, fn: () => T): T;

/** Built-in icon names for `Image(systemName:)`. */
export const SystemIcons: Record<string, string>;


/** Install the scoped `.environment` / `.environmentObject` on a legacy View class. */
export function extendViewWithEnvironment(ViewClass: Function): void;
