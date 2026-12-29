import { Test, TestingModule } from '@nestjs/testing';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PlansController } from './plans.controller';
import { PlansService } from './plans.service';

describe('PlansController', () => {
  const plans = {
    getPlan: jest.fn(),
    createEntry: jest.fn(),
    updateEntry: jest.fn(),
    deleteEntry: jest.fn(),
    confirmMatch: jest.fn(),
    skipMatch: jest.fn(),
    unmatch: jest.fn(),
    previewRecovery: jest.fn(),
    applyRecovery: jest.fn(),
  };
  let controller: PlansController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PlansController],
      providers: [{ provide: PlansService, useValue: plans }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: jest.fn().mockReturnValue(true) })
      .compile();
    controller = module.get(PlansController);
    jest.clearAllMocks();
  });

  it('scopes every plan read and write to the authenticated user id', async () => {
    const req = { user: { userId: 'user_1' } } as never;
    await controller.getPlan(req);
    await controller.create(req, {
      kind: 'income',
      name: 'Salary',
      amountKobo: 1000,
      dueOn: '2027-02-15',
      cadence: 'monthly',
    });
    await controller.update(req, 'entry_1', { name: 'Pay' });
    await controller.remove(req, 'entry_1');
    expect(plans.getPlan).toHaveBeenCalledWith('user_1');
    expect(plans.createEntry).toHaveBeenCalledWith(
      'user_1',
      expect.objectContaining({ name: 'Salary' }),
    );
    expect(plans.updateEntry).toHaveBeenCalledWith('user_1', 'entry_1', {
      name: 'Pay',
    });
    expect(plans.deleteEntry).toHaveBeenCalledWith('user_1', 'entry_1');
  });

  it('scopes match confirm, skip, and unmatch to the authenticated user id', async () => {
    const req = { user: { userId: 'user_1' } } as never;
    const payload = {
      transactionId: 'txn_1',
      planEntryId: 'loan',
      occurrenceOn: '2027-02-16',
    };
    await controller.confirmMatch(req, payload);
    await controller.skipMatch(req, payload);
    await controller.unmatch(req, 'match_1');
    expect(plans.confirmMatch).toHaveBeenCalledWith('user_1', payload);
    expect(plans.skipMatch).toHaveBeenCalledWith('user_1', payload);
    expect(plans.unmatch).toHaveBeenCalledWith('user_1', 'match_1');
  });

  it('scopes recovery preview and apply to the authenticated user id', async () => {
    const req = { user: { userId: 'user_1' } } as never;
    const preview = { kind: 'existing_shortfall' as const };
    const apply = {
      optionId: 'pause:food:2027-02-04',
      kind: 'existing_shortfall' as const,
    };
    await controller.previewRecovery(req, preview);
    await controller.applyRecovery(req, apply);
    expect(plans.previewRecovery).toHaveBeenCalledWith('user_1', preview);
    expect(plans.applyRecovery).toHaveBeenCalledWith('user_1', apply);
  });
});
