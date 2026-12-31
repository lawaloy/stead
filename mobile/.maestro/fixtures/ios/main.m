#import <Foundation/Foundation.h>

// Files marks the statement pending an update when the picker copies it.
// This process stays alive and presents the file so that update can finish.
// An exited source leaves the destination app holding the copy claim.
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

    StatementPresenter *presenter = [StatementPresenter new];
    presenter.presentedURL = target;
    [NSFileCoordinator addFilePresenter:presenter];
    [[NSRunLoop currentRunLoop] run];
  }
  return 0;
}
