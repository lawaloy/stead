import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  MAX_STATEMENT_PDF_BYTES,
  StatementPdfBusyException,
  StatementPdfPool,
} from './statement-pdf';
import type { Request, Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { JwtUser } from '../auth/jwt-user.interface';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { ListTransactionsQueryDto } from './dto/list-transactions.dto';
import { UpdateTransactionDto } from './dto/update-transaction.dto';
import {
  ConfirmTransactionImportDto,
  PreviewTransactionImportDto,
} from './dto/transaction-import.dto';
import { TransactionsService } from './transactions.service';

@UseGuards(JwtAuthGuard)
@Controller('transactions')
export class TransactionsController {
  constructor(
    private readonly transactions: TransactionsService,
    private readonly statementPdf: StatementPdfPool,
  ) {}

  @Post()
  create(
    @Req() req: Request & { user: JwtUser },
    @Body() dto: CreateTransactionDto,
  ) {
    return this.transactions.create(req.user.userId, dto);
  }

  @Post('import/pdf')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: MAX_STATEMENT_PDF_BYTES,
        files: 1,
        fields: 0,
        parts: 2,
      },
    }),
  )
  async extractPdf(
    @Res({ passthrough: true }) res: Response,
    @UploadedFile() file?: { buffer: Buffer },
  ) {
    try {
      return await this.statementPdf.extract(file?.buffer);
    } catch (error) {
      if (error instanceof StatementPdfBusyException)
        res.setHeader('Retry-After', String(error.retryAfterSeconds));
      throw error;
    }
  }

  @Post('import/preview')
  previewImport(
    @Req() req: Request & { user: JwtUser },
    @Body() dto: PreviewTransactionImportDto,
  ) {
    return this.transactions.previewImport(req.user.userId, dto);
  }

  @Post('import')
  confirmImport(
    @Req() req: Request & { user: JwtUser },
    @Body() dto: ConfirmTransactionImportDto,
  ) {
    return this.transactions.confirmImport(req.user.userId, dto);
  }

  @Get()
  list(
    @Req() req: Request & { user: JwtUser },
    @Query() query: ListTransactionsQueryDto,
  ) {
    return this.transactions.list(req.user.userId, query);
  }

  @Patch(':id')
  update(
    @Req() req: Request & { user: JwtUser },
    @Param('id') id: string,
    @Body() dto: UpdateTransactionDto,
  ) {
    return this.transactions.update(req.user.userId, id, dto);
  }

  @Delete(':id')
  remove(@Req() req: Request & { user: JwtUser }, @Param('id') id: string) {
    return this.transactions.remove(req.user.userId, id);
  }
}
