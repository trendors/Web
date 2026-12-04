export interface User {
  id: number;
  user_name: string;
  first_name: string;
  last_name: string;
  trendors_id: string;
  phone_number?: string;
  email: string;
  twitter_handle?: string;
  facebook_username?: string;
  instagram_handle?: string;
  createdAt?: Date;
  updatedAt?: Date;
  deletedAt?: Date;
  paystackRecipientCode?: string
  /** Set once a payout bank account is saved (checked with the bank to be in the user's name). */
  payout_account_number?: string
}

export interface ApiResponse<T = null> {
  message: string;
  error: boolean;
  data?: T;
  token?: string;
}

export type LoginResponse = {
  data: {
    token: string;
    user: User | null;
    message: string;
  error: boolean;
  };
  
};

export type RegisterResponse = ApiResponse<{
  user: User;
}>;

export interface RegisterDto {
  user_name: string;
  first_name: string;
  last_name: string;
  email: string;
  password: string;
  phone_number?: string;
}

export interface ForgotPasswordDto {
  email: string;
}

export interface ResetPasswordDto {
  token: string;
  newPassword: string;
}

export interface ChangePasswordDto {
  oldPassword: string;
  newPassword: string;
}

export interface UpdateUserDto {
  user_name?: string;
  first_name?: string;
  last_name?: string;
  phone_number?: string;
  twitter_handle?: string;
  instagram_handle?: string;
  facebook_username?: string;
}

export type PasswordResetResponse = ApiResponse<null>;

export type ChangePasswordResponse = ApiResponse<null>;

export type ForgotPasswordResponse = ApiResponse<{ resetToken: string }>;

export type MetaPlatform = 'instagram' | 'facebook';

/** A connected Instagram or Facebook account, as GET /user/meta/connections returns it. */
export interface MetaConnection {
  platform: MetaPlatform;
  username: string | null;
  image: string | null;
  followers: number | null;
  /** Meta stopped accepting the stored access: the user must connect again. */
  needs_reconnect: boolean;
  /** 'bio': added with a bio code and checked by Trendors, not signed in. */
  via?: 'bio' | 'login';
}

/** One account offered when a login shares several (POST /user/meta/choose picks one). */
export interface MetaConnectOption {
  id: string;
  name: string;
  username: string | null;
  image: string | null;
  followers: number | null;
}
