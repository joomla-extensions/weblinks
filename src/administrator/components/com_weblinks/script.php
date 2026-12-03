<?php

/**
 * @package     Joomla.Administrator
 * @subpackage  Weblinks
 *
 * @copyright   Copyright (C) 2005 - 2026 Open Source Matters, Inc. All rights reserved.
 * @license     GNU General Public License version 2 or later; see LICENSE.txt
 */

// phpcs:disable PSR1.Files.SideEffects
\defined('_JEXEC') or die;
// phpcs:enable PSR1.Files.SideEffects

use Joomla\CMS\Application\CMSApplicationInterface;
use Joomla\CMS\Factory;
use Joomla\CMS\Installer\InstallerAdapter;
use Joomla\CMS\Installer\InstallerScript;
use Joomla\CMS\Installer\InstallerScriptInterface;
use Joomla\CMS\Language\Text;
use Joomla\CMS\Table\Category;
use Joomla\Database\DatabaseInterface;
use Joomla\DI\Container;
use Joomla\DI\ServiceProviderInterface;
use Joomla\Event\Dispatcher;
use Joomla\Filesystem\Exception\FilesystemException;
use Joomla\Filesystem\File;
use Joomla\Filesystem\Folder;

return new class () implements ServiceProviderInterface {
    /**
     * Registers the Weblinks installer script in the DI container.
     *
     * @param  Container  $container  The DI container.
     *
     * @return void
     */
    public function register(Container $container)
    {
        $container->set(
            InstallerScriptInterface::class,
            new class ($container->get(DatabaseInterface::class)) extends InstallerScript implements InstallerScriptInterface {
                private DatabaseInterface $db;
                private CMSApplicationInterface $app;

                /**
                 * Class constructor.
                 *
                 * @param  DatabaseInterface        $db   The database driver.
                 */
                public function __construct(DatabaseInterface $db)
                {
                    $this->app           = Factory::getApplication();
                    $this->db            = $db;
                    $this->minimumJoomla = '5.4.0';
                    $this->minimumPhp    = '8.1.0';
                }

                /**
                 * Runs on component installation.
                 *
                 * @param  InstallerAdapter  $parent  The installer adapter.
                 *
                 * @return bool  True on success.
                 */
                public function install(InstallerAdapter $parent): bool
                {
                    $this->app->getLanguage()->load('com_weblinks', JPATH_ADMINISTRATOR);
                    $this->createCategory();
                    $this->addDashboardMenu('weblink', 'weblink');
                    $this->app->enqueueMessage(Text::_('COM_WEBLINKS_SUCCESS_INSTALL'));

                    return true;
                }

                /**
                 * Runs on component update.
                 *
                 * @param  InstallerAdapter  $parent  The installer adapter.
                 *
                 * @return bool  True on success.
                 */
                public function update(InstallerAdapter $parent): bool
                {
                    $this->app->getLanguage()->load('com_weblinks', JPATH_ADMINISTRATOR);
                    $this->app->enqueueMessage(Text::_('COM_WEBLINKS_SUCCESS_UPDATE'));
                    $this->addDashboardMenu('weblink', 'weblink');
                    return true;
                }

                /**
                 * Runs on component uninstall.
                 *
                 * @param  InstallerAdapter  $parent  The installer adapter.
                 *
                 * @return bool  True on success.
                 */
                public function uninstall(InstallerAdapter $parent): bool
                {
                    $this->app->getLanguage()->load('com_weblinks', JPATH_ADMINISTRATOR);
                    $this->app->enqueueMessage(Text::_('COM_WEBLINKS_SUCCESS_UNINSTALL'));

                    return true;
                }

                /**
                 * Method to run before install/update/uninstall.
                 *
                 * @param  string           $type    The type of change (install, update, discover_install, uninstall).
                 * @param  InstallerAdapter $parent  The installer adapter.
                 *
                 * @return bool  False to abort the operation.
                 */
                public function preflight($type, $parent): bool
                {

                    if (version_compare(PHP_VERSION, $this->minimumPhp, '<')) {
                        $this->app->enqueueMessage(\sprintf(Text::_('JLIB_INSTALLER_MINIMUM_PHP'), $this->minimumPhp), 'error');
                        return false;
                    }

                    if (version_compare(JVERSION, $this->minimumJoomla, '<')) {
                        $this->app->enqueueMessage(\sprintf(Text::_('JLIB_INSTALLER_MINIMUM_JOOMLA'), $this->minimumJoomla), 'error');
                        return false;
                    }

                    return true;
                }

                /**
                 * Method to run after install/update/uninstall.
                 *
                 * @param  string           $type    The type of change (install, update, discover_install, uninstall).
                 * @param  InstallerAdapter $parent  The installer adapter.
                 *
                 * @return bool  True on success.
                 */
                public function postflight(string $type, InstallerAdapter $parent): bool
                {
                    $this->deleteUnexistingFiles();

                    return true;
                }

                /**
                 * Ensures the default 'Uncategorised' category for com_weblinks exists.
                 *
                 * @return bool  True on success, false on failure.
                 */
                private function createCategory(): bool
                {
                    // Initialize a new category
                    $category = new Category($this->db);
                    $category->setDispatcher(new Dispatcher());

                    // Check if the Uncategorised category exists before adding it
                    if (!$category->load(['extension' => 'com_weblinks', 'title' => 'Uncategorised'])) {
                        $category->extension        = 'com_weblinks';
                        $category->title            = 'Uncategorised';
                        $category->description      = '';
                        $category->published        = 1;
                        $category->access           = 1;
                        $category->params           = '{"category_layout":"","image":""}';
                        $category->metadata         = '{"author":"","robots":""}';
                        $category->metadesc         = '';
                        $category->metakey          = '';
                        $category->language         = '*';
                        $category->checked_out_time = null;
                        $category->version          = 1;
                        $category->hits             = 0;
                        $category->modified_user_id = 0;
                        $category->checked_out      = null;

                        // Set the location in the tree
                        $category->setLocation(1, 'last-child');

                        try {
                            // Check to make sure our data is valid
                            $category->check();
                        } catch (\Exception $e) {
                            $this->app->enqueueMessage(Text::sprintf('COM_WEBLINKS_ERROR_INSTALL_CATEGORY', $e->getMessage()), 'error');

                            return false;
                        }

                        try {
                            // Now store the category
                            $category->store(true);
                        } catch (\Exception $e) {
                            $this->app->enqueueMessage(Text::sprintf('COM_WEBLINKS_ERROR_INSTALL_CATEGORY', $e->getMessage()), 'error');

                            return false;
                        }

                        // Build the path for our category
                        $category->rebuildPath($category->id);
                    }

                    return true;
                }

                /**
                 * Removes legacy/unexisting files and folders from previous versions.
                 *
                 * @return void
                 */
                private function deleteUnexistingFiles()
                {
                    $files = [
                      '/administrator/components/com_weblinks/helpers/associations.php',
                      '/administrator/components/com_weblinks/sql/install.sqlsrv.sql',
                      '/administrator/components/com_weblinks/sql/uninstall.sqlsrv.sql',
                      '/administrator/components/com_weblinks/tmpl/weblink/edit_metadata.php',
                      '/administrator/components/com_weblinks/tmpl/weblink/edit_params.php',
                      '/administrator/components/com_weblinks/tmpl/weblink/modal_associations.php',
                      '/administrator/components/com_weblinks/tmpl/weblink/modal_metadata.php',
                      '/administrator/components/com_weblinks/tmpl/weblink/modal_params.php',
                      '/administrator/language/en-GB/en-GB.com_weblinks.ini',
                      '/administrator/language/en-GB/en-GB.com_weblinks.sys.ini',
                      '/components/com_weblinks/helpers/association.php',
                      '/components/com_weblinks/helpers/category.php',
                      '/language/en-GB/en-GB.com_weblinks.ini',
                      '/language/en-GB/en-GB.mod_weblinks.ini',
                      '/language/en-GB/en-GB.mod_weblinks.sys.ini',
                      '/language/en-GB/en-GB.pkg_weblinks.sys.ini',
                      '/language/de-DE/com_weblinks.sys.ini',
                      '/modules/mod_weblinks/helper.php',
                      '/modules/mod_weblinks/mod_weblinks.php',
                    ];

                    $folders = [
                        '/administrator/components/com_weblinks/helpers/html',
                        '/administrator/components/com_weblinks/sql/updates/sqlsrv',
                    ];

                    foreach ($files as $file) {
                        if (is_file(JPATH_ROOT . $file)) {
                            try {
                                File::delete(JPATH_ROOT . $file);
                            } catch (FilesystemException $e) {
                                echo Text::sprintf('FILES_JOOMLA_ERROR_FILE_FOLDER', $file) . '<br>';
                            }
                        }
                    }

                    foreach ($folders as $folder) {
                        if (is_dir(JPATH_ROOT . $folder)) {
                            try {
                                Folder::delete(JPATH_ROOT . $folder);
                            } catch (FilesystemException | \UnexpectedValueException $exception) {
                                echo Text::sprintf('FILES_JOOMLA_ERROR_FILE_FOLDER', $folder) . '<br>';
                            }
                        }
                    }
                }
            }
        );
    }
};
