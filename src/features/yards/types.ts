export interface YardItem {
  id: string;
  /** The branch the yard belongs to; null only for yards added before yards sat under a branch. */
  branchId: string | null;
  name: string;
  /** The full address, as Google reads it. */
  address: string;
  isActive: boolean;
}

/** A yard in a dropdown. */
export interface YardOption {
  value: string;
  label: string;
}
