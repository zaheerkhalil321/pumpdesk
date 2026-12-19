/** The signed-in person, for Settings > Your account. */
export interface MyAccount {
  fullName: string;
  /** Their sign-in email. Shown, not editable here. */
  email: string;
  roleLabel: string;
}
