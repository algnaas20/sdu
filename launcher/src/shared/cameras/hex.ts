/** One byte in two digits. */
export const hex = (value: number) => ("0" + value.toString(16)).slice(-2);
