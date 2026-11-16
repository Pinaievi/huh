import {
  ArgumentMetadata,
  BadRequestException,
  Injectable,
  PipeTransform,
} from "@nestjs/common";

@Injectable()
export class ParseInt32Pipe implements PipeTransform<string, number> {
  transform(value: string, metadata: ArgumentMetadata): number {
    if (!/^-?\d+$/.test(value)) {
      throw new BadRequestException(
        `Validation failed (${metadata.data ?? "param"} must be an integer)`,
      );
    }

    const parsed = Number(value);
    if (
      !Number.isSafeInteger(parsed) ||
      parsed < -2147483648 ||
      parsed > 2147483647
    ) {
      throw new BadRequestException(
        `Validation failed (${metadata.data ?? "param"} is out of range)`,
      );
    }
    return parsed;
  }
}
