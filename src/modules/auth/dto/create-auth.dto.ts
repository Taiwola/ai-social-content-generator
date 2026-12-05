export class CreateAuthDto {}

export class CodeChallengeDto {
    verifier!: string
    challenge?: string
}