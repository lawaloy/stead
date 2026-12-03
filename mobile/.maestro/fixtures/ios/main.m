#import <Foundation/Foundation.h>

// This simulator-only app publishes its bundled statements through its own
// shared Documents directory, like a bank app exporting a statement to Files.
int main(void) {
  @autoreleasepool {
    NSFileManager *files = NSFileManager.defaultManager;
    NSError *error = nil;
    NSURL *documents = [files URLForDirectory:NSDocumentDirectory
                                     inDomain:NSUserDomainMask
                            appropriateForURL:nil create:YES error:&error];
    if (!documents) {
      NSLog(@"Cannot locate Documents: %@", error);
      return 1;
    }
    NSFileCoordinator *coordinator = [[NSFileCoordinator alloc] initWithFilePresenter:nil];
    for (NSString *ext in @[@"csv", @"pdf"]) {
      NSArray<NSURL *> *sources = [NSBundle.mainBundle URLsForResourcesWithExtension:ext subdirectory:nil];
      if (sources.count != 1) {
        NSLog(@"Expected one bundled %@ fixture", ext);
        return 1;
      }
      NSURL *source = sources.firstObject;
      NSURL *target = [documents URLByAppendingPathComponent:source.lastPathComponent];
      __block NSError *copyError = nil;
      [coordinator coordinateWritingItemAtURL:target options:0 error:&error byAccessor:^(NSURL *url) {
        [files copyItemAtURL:source toURL:url error:&copyError];
      }];
      if (error || copyError) {
        NSLog(@"Cannot publish %@: %@", ext, error ?: copyError);
        return 1;
      }
    }
  }
  return 0;
}
