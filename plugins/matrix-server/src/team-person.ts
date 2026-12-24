/** Someone on the team who has a Matrix account. */
export interface TeamPerson {
  userId: string;
  name: string;
  /** All their Matrix ids. The first names them in what Studio is told. */
  accounts: string[];
  /** What they may read of the brain. */
  level: "trusted" | "admin";
}
