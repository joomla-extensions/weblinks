<?php

/**
 * @package     Joomla.Site
 * @subpackage  com_weblinks
 *
 * @copyright   (C) 2006 Open Source Matters, Inc. <https://www.joomla.org>
 * @license     GNU General Public License version 2 or later; see LICENSE.txt
 */

namespace Joomla\Component\Weblinks\Site\Model;

use Joomla\CMS\Component\ComponentHelper;
use Joomla\CMS\Factory;
use Joomla\CMS\Language\Multilanguage;
use Joomla\CMS\Language\Text;
use Joomla\CMS\MVC\Model\AdminModel;
use Joomla\Database\ParameterType;
use Joomla\Registry\Registry;

// phpcs:disable PSR1.Files.SideEffects
\defined('_JEXEC') or die;
// phpcs:enable PSR1.Files.SideEffects

/**
 * Weblinks Component Weblink Model
 */
class WeblinkModel extends AdminModel
{
    /**
     * Model context string.
     *
     * @var string
     */
    protected $_context = 'com_weblinks.weblink';

    /**
     * Method to auto-populate the model state.
     *
     * Note. Calling getState in this method will result in recursion.
     *
     * @return void
     */
    protected function populateState()
    {
        $app = Factory::getApplication();

        $pk = $app->getInput()->getInt('id');
        $this->setState('weblink.id', $pk);

        $params = $app->getParams();
        $this->setState('params', $params);

        $user  = $this->getCurrentUser();
        $asset = empty($pk) ? 'com_weblinks' : 'com_weblinks.weblink.' . $pk;

        if ((!$user->authorise('core.edit.state', $asset)) && (!$user->authorise('core.edit', $asset))) {
            // In com_weblinks lo stato pubblicato è tipicamente 1 e archiviato 2
            $this->setState('filter.published', 1);
            $this->setState('filter.archived', 2);
        }

        $this->setState('filter.language', Multilanguage::isEnabled());
    }

    /**
     * Method to get weblink data.
     *
     * @param   integer  $pk  The id of the weblink.
     *
     * @return  object|boolean  Item data object on success, boolean false on failure.
     */
    public function getItem($pk = null)
    {
        $user = $this->getCurrentUser();
        $pk   = (int) ($pk ?: $this->getState('weblink.id'));

        if ($this->_item === null) {
            $this->_item = [];
        }

        if (!isset($this->_item[$pk])) {
            try {
                $db    = $this->getDatabase();
                $query = $db->createQuery();

                $query->select(
                    $this->getState(
                        'item.select',
                        [
                            $db->quoteName('a.id'),
                            $db->quoteName('a.catid'),
                            $db->quoteName('a.title'),
                            $db->quoteName('a.alias'),
                            $db->quoteName('a.url'),
                            $db->quoteName('a.description'),
                            $db->quoteName('a.state'),
                            $db->quoteName('a.checked_out'),
                            $db->quoteName('a.checked_out_time'),
                            $db->quoteName('a.ordering'),
                            $db->quoteName('a.params'),
                            $db->quoteName('a.hits'),
                            $db->quoteName('a.language'),
                            $db->quoteName('a.publish_up'),
                            $db->quoteName('a.publish_down'),
                            $db->quoteName('a.created'),
                            $db->quoteName('a.created_by'),
                            $db->quoteName('a.modified'),
                            $db->quoteName('a.modified_by'),
                            $db->quoteName('a.access'),
                            $db->quoteName('a.images'),
                        ]
                    )
                )
                    ->select(
                        [
                            $db->quoteName('c.title', 'category_title'),
                            $db->quoteName('c.alias', 'category_alias'),
                            $db->quoteName('c.access', 'category_access'),
                            $db->quoteName('c.published', 'category_published'),
                            $db->quoteName('c.language', 'category_language'),
                        ]
                    )
                    ->from($db->quoteName('#__weblinks', 'a'))
                    ->join(
                        'INNER',
                        $db->quoteName('#__categories', 'c'),
                        $db->quoteName('c.id') . ' = ' . $db->quoteName('a.catid')
                    )
                    ->where(
                        [
                            $db->quoteName('a.id') . ' = :pk',
                            $db->quoteName('c.published') . ' > 0',
                        ]
                    )
                    ->bind(':pk', $pk, ParameterType::INTEGER);

                // Filtro lingua (default true se chiamato senza populateState)
                $filterLang = $this->getState('filter.language');
                if ($filterLang === null || $filterLang) {
                    $query->whereIn(
                        $db->quoteName('a.language'),
                        [Factory::getLanguage()->getTag(), '*'],
                        ParameterType::STRING
                    );
                }

                // Filtro date di pubblicazione (publish_up / publish_down) se l'utente non può modificare/gestire stato
                $canManage = $user->authorise('core.edit.state', 'com_weblinks.weblink.' . $pk)
                    || $user->authorise('core.edit', 'com_weblinks.weblink.' . $pk);

                if (!$canManage) {
                    $nowDate = Factory::getDate()->toSql();

                    $query->extendWhere(
                        'AND',
                        [
                            $db->quoteName('a.publish_up') . ' IS NULL',
                            $db->quoteName('a.publish_up') . ' <= :publishUp',
                        ],
                        'OR'
                    )
                        ->extendWhere(
                            'AND',
                            [
                                $db->quoteName('a.publish_down') . ' IS NULL',
                                $db->quoteName('a.publish_down') . ' >= :publishDown',
                            ],
                            'OR'
                        )
                        ->bind([':publishUp', ':publishDown'], $nowDate);
                }

                // Filtro stato: se non impostato (es. chiamata diretta senza populateState), default solo pubblicati (1)
                $published = $this->getState('filter.published');
                if ($published === null && !$canManage) {
                    $published = 1;
                }

                $archived = $this->getState('filter.archived');

                if (is_numeric($published)) {
                    $states = [(int) $published];
                    if (is_numeric($archived)) {
                        $states[] = (int) $archived;
                    }

                    $query->whereIn(
                        $db->quoteName('a.state'),
                        $states,
                        ParameterType::INTEGER
                    );
                }

                $db->setQuery($query);
                $data = $db->loadObject();

                if (empty($data)) {
                    throw new \Exception(Text::_('COM_WEBLINKS_ERROR_WEBLINK_NOT_FOUND'), 404);
                }

                if (is_numeric($published)) {
                    $allowedStates = [(int) $published];
                    if (is_numeric($archived)) {
                        $allowedStates[] = (int) $archived;
                    }

                    if (!\in_array((int) $data->state, $allowedStates, true)) {
                        throw new \Exception(Text::_('COM_WEBLINKS_ERROR_WEBLINK_NOT_FOUND'), 404);
                    }
                }

                // Parametri del weblink dal DB (prima di sovrascrivere $data->params con l'oggetto Registry)
                $rawItemParams = $data->params ?? '';
                $itemParams    = $rawItemParams instanceof Registry
                    ? $rawItemParams
                    : new Registry((string) $rawItemParams);

                // Parametri di stato / menu / globali (sempre un Registry valido prima di clone)
                $stateParams = $this->getState('params');

                if ($stateParams instanceof Registry) {
                    $data->params = clone $stateParams;
                } elseif (!empty($stateParams)) {
                    $data->params = new Registry((string) $stateParams);
                } else {
                    $data->params = clone ComponentHelper::getParams('com_weblinks', true);
                }

                $globalParams = ComponentHelper::getParams('com_weblinks', true);

                foreach ($data->params->toArray() as $key => $value) {
                    if ($value === 'use_weblink') {
                        $data->params->set($key, $itemParams->get($key, $globalParams->get($key)));
                    }
                }

                $data->params->merge($itemParams);

                // Permessi di visualizzazione (access weblink + access categoria)
                $groups = $user->getAuthorisedViewLevels();

                if ($data->catid == 0 || $data->category_access === null) {
                    $canView = \in_array($data->access, $groups);
                } else {
                    $canView = \in_array($data->access, $groups)
                        && \in_array($data->category_access, $groups);
                }

                $data->params->set('access-view', $canView);

                if (!$canView && !$canManage) {
                    throw new \Exception(Text::_('JERROR_ALERTNOAUTHOR'), 403);
                }

                $this->_item[$pk] = $data;
            } catch (\Exception $e) {
                if ($e->getCode() == 404 || $e->getCode() == 403) {
                    throw $e;
                }

                $this->setError($e);
                $this->_item[$pk] = false;
            }
        }

        return $this->_item[$pk];
    }

    /**
     * Cleans the cache of com_weblinks and related modules.
     *
     * @param   string  $group  Cache group name.
     *
     * @return  void
     */
    protected function cleanCache($group = null)
    {
        parent::cleanCache('com_weblinks');
        parent::cleanCache('mod_weblinks');
    }

    /**
     * Increment the hit counter for the weblink.
     *
     * @param   integer  $pk  Optional primary key of the weblink to increment.
     *
     * @return  boolean  True if successful; false otherwise and internal error set.
     */
    public function hit($pk = 0)
    {
        $input    = Factory::getApplication()->getInput();
        $hitcount = $input->getInt('hitcount', 1);

        if ($hitcount) {
            $pk = (!empty($pk)) ? $pk : (int) $this->getState('weblink.id');

            if ($pk > 0) {
                $db    = $this->getDatabase();
                $query = $db->createQuery()
                    ->update($db->quoteName('#__weblinks'))
                    ->set($db->quoteName('hits') . ' = ' . $db->quoteName('hits') . ' + 1')
                    ->where($db->quoteName('id') . ' = :pk')
                    ->bind(':pk', $pk, ParameterType::INTEGER);

                $db->setQuery($query);

                try {
                    $db->execute();
                } catch (\RuntimeException $e) {
                    $this->setError($e);

                    return false;
                }
            }
        }

        return true;
    }

    /**
     * Abstract method for getting the form from the model.
     *
     * @param   array    $data      Data for the form.
     * @param   boolean  $loadData  True if the form is to load its own data (default case), false if not.
     *
     * @return  mixed  A JForm object on success, false on failure
     *
     * @since  5.1.0
     */
    public function getForm($data = [], $loadData = true)
    {
        // Get the form.
        $form = $this->loadForm('com_weblinks.weblink', 'weblink', ['control' => 'jform', 'load_data' => $loadData]);

        // Determine correct permissions to check.
        if ($this->getState('weblink.id')) {
            // Existing record. Can only edit in selected categories.
            $form->setFieldAttribute('catid', 'action', 'core.edit');
        } else {
            // New record. Can only create in selected categories.
            $form->setFieldAttribute('catid', 'action', 'core.create');
        }

        // Modify the form based on access controls.
        if (!$this->canEditState((object) $data)) {
            // Disable fields for display.
            $form->setFieldAttribute('ordering', 'disabled', 'true');
            $form->setFieldAttribute('state', 'disabled', 'true');
            $form->setFieldAttribute('publish_up', 'disabled', 'true');
            $form->setFieldAttribute('publish_down', 'disabled', 'true');

            // Disable fields while saving.
            // The controller has already verified this is a record you can edit.
            $form->setFieldAttribute('ordering', 'filter', 'unset');
            $form->setFieldAttribute('state', 'filter', 'unset');
            $form->setFieldAttribute('publish_up', 'filter', 'unset');
            $form->setFieldAttribute('publish_down', 'filter', 'unset');
        }

        // Don't allow to change the created_by user if not allowed to access com_users.
        if (!$this->getCurrentUser()->authorise('core.manage', 'com_users')) {
            $form->setFieldAttribute('created_by', 'filter', 'unset');
        }

        return $form;
    }
}
