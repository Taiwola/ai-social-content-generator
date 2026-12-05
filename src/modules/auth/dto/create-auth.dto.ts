export class CreateAuthDto {}

export class CreateAuthorizationCodeDto {
  client_id!: string;
  user_id!: string;
  code_challenge!: string;
  code_challenge_method!: string;
}

export class RedeemAuthorizationCodeDto {
  code!: string;
  code_verifier!: string;
}
