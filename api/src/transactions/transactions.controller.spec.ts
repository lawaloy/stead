import { Test, TestingModule } from '@nestjs/testing';
import { TransactionsController } from './transactions.controller';
import { TransactionsService } from './transactions.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { StatementPdfBusyException, StatementPdfPool } from './statement-pdf';

describe('TransactionsController', () => {
  let controller: TransactionsController;
  const transactions = {
    create: jest.fn(),
    list: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    previewImport: jest.fn(),
    confirmImport: jest.fn(),
  };
  const statementPdf = { extract: jest.fn() };

  beforeEach(async () => {
    const moduleBuilder = Test.createTestingModule({
      controllers: [TransactionsController],
      providers: [
        {
          provide: TransactionsService,
          useValue: transactions,
        },
        { provide: StatementPdfPool, useValue: statementPdf },
      ],
    });

    const module: TestingModule = await moduleBuilder
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: jest.fn().mockReturnValue(true) })
      .compile();

    controller = module.get<TransactionsController>(TransactionsController);
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('scopes create to the authenticated user id', () => {
    const dto = {
      direction: 'in' as const,
      amountKobo: 150_000,
      occurredAt: '2026-07-24T09:00:00.000Z',
      note: 'paycheck',
    };
    const req = { user: { userId: 'user_1' } };

    void controller.create(req as never, dto);

    expect(transactions.create).toHaveBeenCalledWith('user_1', dto);
  });

  it('scopes list to the authenticated user id and query', () => {
    const query = { limit: 20, cursor: 'tx_cursor' };
    const req = { user: { userId: 'user_1' } };

    void controller.list(req as never, query as never);

    expect(transactions.list).toHaveBeenCalledWith('user_1', query);
  });

  it('scopes preview and confirmation imports to the authenticated user', () => {
    const req = { user: { userId: 'user_1' } };
    const preview = { csv: 'date,description,amount,type' };
    const confirm = { ...preview, rowNumbers: [2] };

    void controller.previewImport(req as never, preview);
    void controller.confirmImport(req as never, confirm);

    expect(transactions.previewImport).toHaveBeenCalledWith('user_1', preview);
    expect(transactions.confirmImport).toHaveBeenCalledWith('user_1', confirm);
  });

  it('scopes update to the authenticated user id and transaction id', () => {
    const dto = { note: 'corrected note' };
    const req = { user: { userId: 'user_1' } };

    void controller.update(req as never, 'tx_1', dto);

    expect(transactions.update).toHaveBeenCalledWith('user_1', 'tx_1', dto);
  });

  it('scopes remove to the authenticated user id and transaction id', () => {
    const req = { user: { userId: 'user_1' } };

    void controller.remove(req as never, 'tx_1');

    expect(transactions.remove).toHaveBeenCalledWith('user_1', 'tx_1');
  });

  describe('extractPdf', () => {
    const file = { buffer: Buffer.from('%PDF-1.4') };
    const response = () => ({ setHeader: jest.fn() });

    it('returns the extracted statement', async () => {
      statementPdf.extract.mockResolvedValue({ csv: 'Date' });
      const res = response();
      await expect(controller.extractPdf(res as never, file)).resolves.toEqual({
        csv: 'Date',
      });
      expect(statementPdf.extract).toHaveBeenCalledWith(file.buffer);
      expect(res.setHeader).not.toHaveBeenCalled();
    });

    it('tells a busy client when to retry', async () => {
      const busy = new StatementPdfBusyException(2);
      statementPdf.extract.mockRejectedValue(busy);
      const res = response();
      await expect(controller.extractPdf(res as never, file)).rejects.toBe(
        busy,
      );
      expect(res.setHeader).toHaveBeenCalledWith('Retry-After', '2');
    });

    it('passes other failures through without a retry hint', async () => {
      const failure = new Error('Unable to read this PDF.');
      statementPdf.extract.mockRejectedValue(failure);
      const res = response();
      await expect(controller.extractPdf(res as never, undefined)).rejects.toBe(
        failure,
      );
      expect(statementPdf.extract).toHaveBeenCalledWith(undefined);
      expect(res.setHeader).not.toHaveBeenCalled();
    });
  });
});
