#import <Foundation/Foundation.h>

// Each simulator-only source exports one document through its own shared
// Documents directory. Let Files assign its own local provider identifier.
int main(void) {
  @autoreleasepool {
    NSFileManager *files = NSFileManager.defaultManager;
    NSError *error = nil;
    NSURL *documents = [files URLForDirectory:NSDocumentDirectory
                                     inDomain:NSUserDomainMask
                            appropriateForURL:nil create:YES error:&error];
    NSBundle *bundle = NSBundle.mainBundle;
    NSString *name = [bundle objectForInfoDictionaryKey:@"StatementFile"];
    NSURL *source = [bundle.resourceURL URLByAppendingPathComponent:name];
    NSURL *target = [documents URLByAppendingPathComponent:name];
    NSData *contents = [NSData dataWithContentsOfURL:source options:0 error:&error];
    if (!documents || !contents.length) {
      NSLog(@"Cannot prepare statement: %@", error);
      return 1;
    }
    NSFileCoordinator *coordinator = [[NSFileCoordinator alloc] initWithFilePresenter:nil];
    __block NSError *writeError = nil;
    [coordinator coordinateWritingItemAtURL:target options:0 error:&error byAccessor:^(NSURL *url) {
      [contents writeToURL:url options:NSDataWritingWithoutOverwriting error:&writeError];
    }];
    if (error || writeError) {
      NSLog(@"Cannot publish %@: %@", name, error ?: writeError);
      return 1;
    }
    NSLog(@"Published %@", name);
  }
  return 0;
}
