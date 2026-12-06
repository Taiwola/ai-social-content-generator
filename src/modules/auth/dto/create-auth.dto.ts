import { Equals, IsNotEmpty, IsString, Matches } from 'class-validator';

export class CreateAuthDto { }

export class CreateAuthorizationCodeDto {
    @IsNotEmpty()
    @IsString()
    client_id!: string;
    @IsNotEmpty()
    @IsString()
    user_id!: string;
    @IsNotEmpty()
    @IsString()
    code_challenge!: string;
    @IsNotEmpty()
    @IsString()
    code_challenge_method!: string;
}

export class RedeemAuthorizationCodeDto {
    @IsNotEmpty()
    @IsString()
    code!: string;
    @IsNotEmpty()
    @IsString()
    code_verifier!: string;
}


export class AuthorizationRequestDto {
    @IsNotEmpty()
    @IsString()
    @Equals('code')
    response_type!: string;
    @IsNotEmpty()
    @IsString()
    client_id!: string;
    @IsNotEmpty()
    @IsString()
    redirect_uri!: string;
    @IsNotEmpty()
    @IsString()
    scope!: string;
    @IsNotEmpty()
    @IsString()
    state!: string;
    @IsNotEmpty()
    @IsString()
    code_challenge!: string;
    @IsNotEmpty()
    @IsString()
    @Equals('S256')
    @Matches(/^[A-Za-z0-9_-]{43}$/)
    code_challenge_method!: string;
}