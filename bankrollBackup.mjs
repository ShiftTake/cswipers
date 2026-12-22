export async function shareNativeBackup(data, filename, services) {
  if (!services) {
    const [{ Filesystem }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
    services = { filesystem: Filesystem, share: Share };
  }
  const options = { path: filename, directory: 'CACHE' };
  const file = await services.filesystem.writeFile({ ...options, data, encoding: 'utf8' });
  try {
    await services.share.share({ title: 'Portfolio backup', files: [file.uri], dialogTitle: 'Save portfolio backup' });
  } finally {
    await services.filesystem.deleteFile(options).catch(() => {});
  }
}