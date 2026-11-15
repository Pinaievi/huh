import {
  Injectable,
  InternalServerErrorException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const IV_LENGTH = 12;
const TAG_LENGTH = 16;

@Injectable()
export class TokenCipher {
  constructor(private readonly config: ConfigService) {}

  encrypt(plain: string): string {
    const iv = randomBytes(IV_LENGTH);
    const cipher = createCipheriv("aes-256-gcm", this.key(), iv);
    const encrypted = Buffer.concat([
      cipher.update(plain, "utf8"),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();

    return Buffer.concat([iv, tag, encrypted]).toString("base64");
  }

  decrypt(payload: string): string {
    const buffer = Buffer.from(payload, "base64");
    if (buffer.length <= IV_LENGTH + TAG_LENGTH) {
      throw new InternalServerErrorException("Stored secret is invalid");
    }

    const iv = buffer.subarray(0, IV_LENGTH);
    const tag = buffer.subarray(IV_LENGTH, IV_LENGTH + TAG_LENGTH);
    const encrypted = buffer.subarray(IV_LENGTH + TAG_LENGTH);
    const decipher = createDecipheriv("aes-256-gcm", this.key(), iv);
    decipher.setAuthTag(tag);

    try {
      return Buffer.concat([
        decipher.update(encrypted),
        decipher.final(),
      ]).toString("utf8");
    } catch {
      throw new InternalServerErrorException(
        "Stored secret could not be decrypted",
      );
    }
  }

  private key(): Buffer {
    const raw = this.config.get<string>("TOKEN_ENCRYPTION_KEY");
    if (!raw) {
      throw new ServiceUnavailableException("TOKEN_ENCRYPTION_KEY is not set");
    }

    const key = Buffer.from(raw, "base64");
    if (key.length !== 32) {
      throw new ServiceUnavailableException(
        "TOKEN_ENCRYPTION_KEY must decode to 32 bytes",
      );
    }

    return key;
  }
}
