#import <Foundation/Foundation.h>

// Files marks the statement pending an update when the picker copies it.
// After publishing, the runner relaunches this process with --present so the
// source stays alive and can finish that update. Staging itself lets the
// publisher exit, because a still-running source wedged the next simctl call.
@interface StatementPresenter : NSObject <NSFilePresenter>
@property(nonatomic, strong) NSURL *presentedURL;
@end

@implementation StatementPresenter
- (NSURL *)presentedItemURL {
  return self.presentedURL;
}
- (NSOperationQueue *)presentedItemOperationQueue {
  return NSOperationQueue.mainQueue;
}
@end

static NSURL *statementURL(void) {
  NSError *error = nil;
  NSURL *documents = [NSFileManager.defaultManager
      URLForDirectory:NSDocumentDirectory
             inDomain:NSUserDomainMask
    appropriateForURL:nil
               create:YES
                error:&error];
  NSString *name =
      [NSBundle.mainBundle objectForInfoDictionaryKey:@"StatementFile"];
  if (!documents || !name.length) {
    NSLog(@"Cannot locate statement: %@", error);
    return nil;
  }
  return [documents URLByAppendingPathComponent:name];
}

static int publishStatement(NSURL *target) {
  NSError *error = nil;
  NSBundle *bundle = NSBundle.mainBundle;
  NSString *name = [bundle objectForInfoDictionaryKey:@"StatementFile"];
  NSURL *source = [bundle.resourceURL URLByAppendingPathComponent:name];
  NSData *contents = [NSData dataWithContentsOfURL:source options:0 error:&error];
  if (!contents.length) {
    NSLog(@"Cannot prepare statement: %@", error);
    return 1;
  }
  NSFileCoordinator *coordinator =
      [[NSFileCoordinator alloc] initWithFilePresenter:nil];
  __block NSError *writeError = nil;
  [coordinator coordinateWritingItemAtURL:target
                                 options:0
                                   error:&error
                              byAccessor:^(NSURL *url) {
                                [contents writeToURL:url
                                             options:NSDataWritingWithoutOverwriting
                                               error:&writeError];
                              }];
  if (error || writeError) {
    NSLog(@"Cannot publish %@: %@", name, error ?: writeError);
    return 1;
  }
  NSLog(@"Published %@", name);
  return 0;
}

// Each simulator-only source exports one document through its own shared
// Documents directory. Let Files assign its own local provider identifier.
int main(void) {
  @autoreleasepool {
    NSURL *target = statementURL();
    if (!target) return 1;
    BOOL present =
        [NSProcessInfo.processInfo.arguments containsObject:@"--present"];
    if (!present) return publishStatement(target);
    if (![NSFileManager.defaultManager fileExistsAtPath:target.path]) {
      NSLog(@"Cannot present missing statement %@", target.lastPathComponent);
      return 1;
    }
    StatementPresenter *presenter = [StatementPresenter new];
    presenter.presentedURL = target;
    [NSFileCoordinator addFilePresenter:presenter];
    NSLog(@"Presenting %@", target.lastPathComponent);
    [[NSRunLoop currentRunLoop] run];
  }
  return 0;
}
