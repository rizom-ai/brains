// The icon is embedded by Bun's text loader.
declare module "*.svg" {
  const text: string;
  export default text;
}
