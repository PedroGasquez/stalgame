/** Vite turns the import of a picture into its address. */
declare module '*.webp' {
  const url: string;
  export default url;
}
