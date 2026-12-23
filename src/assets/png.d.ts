/** Vite turns the import of a picture into its address. */
declare module '*.png' {
  const url: string;
  export default url;
}
