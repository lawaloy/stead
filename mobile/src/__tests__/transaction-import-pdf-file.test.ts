import {
  getDocumentAsync,
  type DocumentPickerResult,
} from 'expo-document-picker';
import { Directory, File as ExpoFile } from 'expo-file-system';
import { pickTransactionPdf } from '../lib/transaction-import-file';

jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({
  File: jest.fn(),
  Directory: jest.fn(),
  Paths: { cache: 'file:///cache' },
}));

describe('PDF file selection', () => {
  const cache = 'file:///cache/DocumentPicker';
  const uri = cache + '/temporary.pdf';
  const removeCopy = jest.fn();
  const extract = jest.fn().mockResolvedValue({ csv: 'extracted rows' });
  const result = (asset: object) =>
    jest.mocked(getDocumentAsync).mockResolvedValue({
      canceled: false,
      assets: [{ name: 'customer.PDF', uri, ...asset }],
    } as DocumentPickerResult);
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(ExpoFile).mockImplementation(
      () =>
        ({
          parentDirectory: { uri: cache },
          exists: true,
          delete: removeCopy,
        }) as never,
    );
    jest.mocked(Directory).mockImplementation(() => ({ uri: cache }) as never);
    jest.spyOn(FormData.prototype, 'append').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it('uploads the native cache copy under a generic filename and removes the copy', async () => {
    result({});
    await expect(pickTransactionPdf(extract)).resolves.toEqual({
      name: 'customer.PDF',
      csv: 'extracted rows',
    });
    expect(FormData.prototype.append).toHaveBeenCalledWith('file', {
      uri,
      name: 'statement.pdf',
      type: 'application/pdf',
    });
    expect(removeCopy).toHaveBeenCalledTimes(1);
  });
  it('uploads the browser File under a generic filename', async () => {
    const file = { type: 'application/pdf' };
    result({ file });
    await pickTransactionPdf(extract);
    expect(FormData.prototype.append).toHaveBeenCalledWith(
      'file',
      file,
      'statement.pdf',
    );
    expect(removeCopy).not.toHaveBeenCalled();
  });
  it('releases its temporary copy when extraction fails', async () => {
    result({});
    extract.mockRejectedValueOnce(new Error('Unsupported layout'));
    await expect(pickTransactionPdf(extract)).rejects.toThrow(
      'Unsupported layout',
    );
    expect(removeCopy).toHaveBeenCalledTimes(1);
  });
  it('rejects oversized files before upload and preserves originals outside the cache', async () => {
    result({ size: 4 * 1024 * 1024 + 1 });
    jest.mocked(ExpoFile).mockImplementationOnce(
      () =>
        ({
          parentDirectory: { uri: 'file:///Documents' },
          exists: true,
          delete: removeCopy,
        }) as never,
    );
    await expect(pickTransactionPdf(extract)).rejects.toThrow('4 MiB');
    expect(extract).not.toHaveBeenCalled();
    expect(removeCopy).not.toHaveBeenCalled();
  });
});
